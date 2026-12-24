import { issueIdentityCredential, sha256Hex } from "@taptrust/core";
import * as crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { checkRateLimit, clientKey, jsonError, parseJsonBody } from "@/lib/api-utils";
import { extractXmlFromZipBase64, verifyAndExtractEkyc } from "@/lib/ekyc";
import { getServerConfig } from "@/lib/env";

const verifySchema = z
  .object({
    ekycXml: z.string().min(20).max(200_000).optional(),
    zipBase64: z.string().min(20).max(500_000).optional(),
    shareCode: z.string().min(4).max(16).optional(),
    holderPub: z.string().min(32).max(128),
  })
  .refine((d) => Boolean(d.ekycXml) || Boolean(d.zipBase64 && d.shareCode), {
    message: "Provide either ekycXml or zipBase64 + shareCode.",
  });

export async function POST(req: Request) {
  await ensureSeeded();
  if (!checkRateLimit(clientKey(req, "ekyc"), 30, 0.5)) {
    return jsonError("ERR_RATE_LIMIT", "Too many requests. Please slow down.", 429);
  }
  const parsed = await parseJsonBody(req, verifySchema);
  if (!parsed.ok) return parsed.response;

  let xml = parsed.data.ekycXml;
  if (!xml && parsed.data.zipBase64 && parsed.data.shareCode) {
    try {
      xml = await extractXmlFromZipBase64(parsed.data.zipBase64, parsed.data.shareCode);
    } catch (err) {
      return jsonError(
        "ERR_ZIP_INVALID",
        err instanceof Error ? err.message : "Could not extract e-KYC zip archive.",
        400,
      );
    }
  }

  const verification = verifyAndExtractEkyc(xml!);
  if (!verification.ok) {
    return jsonError(verification.code, verification.message, 400);
  }

  const cfg = getServerConfig();
  const credId = crypto.randomUUID();
  const issued = issueIdentityCredential({
    id: credId,
    issuerPrivateKey: cfg.issuer.privateKey,
    issuerPublicKey: cfg.issuer.publicKey,
    holderPub: parsed.data.holderPub,
    claims: {
      ageOver18: verification.claims.ageOver18,
      ageOver21: verification.claims.ageOver21,
      residentState: verification.claims.residentState,
      residentCity: verification.claims.residentCity,
      displayName: verification.claims.displayName,
      idLast4: verification.claims.idLast4,
    },
    assurance: verification.assurance,
  });

  // Persist ONLY metadata (no XML, no DOB, no name, no Aadhaar number)
  const db = await getDb();
  await db.insert(schema.issuedCredentials).values({
    id: credId,
    issuerKid: cfg.issuer.kid,
    holderPubHash: sha256Hex(parsed.data.holderPub),
    claimTypes: Object.keys(verification.claims),
    assurance: verification.assurance,
    iat: issued.payload.iat,
    exp: issued.payload.exp,
    revokedAt: null,
  });

  return NextResponse.json({
    credential: issued.envelope,
    payload: issued.payload,
    disclosures: issued.disclosures,
    derivedClaims: verification.claims,
    assurance: verification.assurance,
    notice: "Source XML was verified in memory and discarded. No PII or Aadhaar number was stored.",
  });
}
