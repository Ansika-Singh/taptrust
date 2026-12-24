import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { jsonError, nowSec, requireOwner } from "@/lib/api-utils";
import { publishNewRevocationSnapshot } from "@/lib/policy";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;

  const { id } = await context.params;
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.issuedCredentials)
    .where(eq(schema.issuedCredentials.id, id))
    .limit(1);
  if (!rows[0]) {
    return jsonError("ERR_CRED_NOT_FOUND", "Issued credential not found.", 404);
  }

  const ts = nowSec();
  await db
    .update(schema.issuedCredentials)
    .set({ revokedAt: ts })
    .where(eq(schema.issuedCredentials.id, id));

  const existingRev = await db
    .select({ id: schema.revocations.id })
    .from(schema.revocations)
    .where(eq(schema.revocations.id, id))
    .limit(1);
  if (existingRev.length === 0) {
    await db.insert(schema.revocations).values({
      id,
      scope: "identity",
      reason: "Revoked by owner",
      ts,
    });
  }

  const published = await publishNewRevocationSnapshot();
  return NextResponse.json({
    ok: true,
    credentialId: id,
    revokedAt: ts,
    revocationVersion: published.snapshot.version,
    txId: published.txId,
  });
}
