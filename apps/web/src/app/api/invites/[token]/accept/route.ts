import { issueGrantCredential, sha256Hex } from "@taptrust/core";
import * as crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec, parseJsonBody } from "@/lib/api-utils";
import { getServerConfig } from "@/lib/env";

const acceptSchema = z.object({
  holderPub: z.string().min(32).max(128),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  await ensureSeeded();
  const { token } = await context.params;
  const parsed = await parseJsonBody(req, acceptSchema);
  if (!parsed.ok) return parsed.response;

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.invites)
    .where(eq(schema.invites.token, token))
    .limit(1);

  const invite = rows[0];
  if (!invite) {
    return jsonError("ERR_INVITE_NOT_FOUND", "Invite link not found.", 404);
  }
  const now = nowSec();
  if (invite.expiresAt < now) {
    return jsonError("ERR_INVITE_EXPIRED", "This invite link has expired.", 410);
  }
  if (invite.uses >= invite.maxUses) {
    return jsonError("ERR_INVITE_EXHAUSTED", "This invite link has reached its usage limit.", 409);
  }

  const cfg = getServerConfig();
  const grantId = crypto.randomUUID();
  const exp = now + invite.grantTtlSec;
  const issued = issueGrantCredential({
    id: grantId,
    issuerPrivateKey: cfg.ownerIssuer.privateKey,
    issuerPublicKey: cfg.ownerIssuer.publicKey,
    holderPub: parsed.data.holderPub,
    group: invite.group,
    deviceIds: invite.deviceIds,
    nbf: now - 5,
    exp,
  });

  await db.insert(schema.grants).values({
    id: grantId,
    holderPubHash: sha256Hex(parsed.data.holderPub),
    group: invite.group,
    deviceIds: invite.deviceIds,
    nbf: issued.payload.nbf,
    exp: issued.payload.exp,
    revokedAt: null,
    revokedReason: null,
  });

  await db
    .update(schema.invites)
    .set({ uses: invite.uses + 1 })
    .where(eq(schema.invites.token, token));

  return NextResponse.json({
    grant: issued.envelope,
    payload: issued.payload,
    kind: invite.kind,
  });
}
