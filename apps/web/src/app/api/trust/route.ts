import { ensureSeeded } from "@/db/ensure-seeded";
import { getServerConfig } from "@/lib/env";
import { getLatestRevocationSnapshot } from "@/lib/policy";
import { NextResponse } from "next/server";

export async function GET() {
  await ensureSeeded();
  const cfg = getServerConfig();
  const revocation = await getLatestRevocationSnapshot();
  return NextResponse.json({
    trustedIssuers: [
      { kid: cfg.issuer.kid, pub: cfg.issuer.publicKeyB64u, role: "identity", name: "TapTrust Demo Issuer" },
      { kid: cfg.ownerIssuer.kid, pub: cfg.ownerIssuer.publicKeyB64u, role: "grant", name: "Dreamers Owner Issuer" },
    ],
    policyKey: {
      kid: cfg.policy.kid,
      pub: cfg.policy.publicKeyB64u,
    },
    chainMode: cfg.chainMode,
    registryAddress: cfg.registryAddress,
    paymentProvider: cfg.paymentProvider,
    revocation: {
      version: revocation.version,
      root: revocation.root,
      issuedAt: revocation.issuedAt,
      revokedCount: revocation.revokedIds.length,
    },
  });
}
