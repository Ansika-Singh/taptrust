import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { jsonError, nowSec, parseJsonBody, requireOwner } from "@/lib/api-utils";
import { publishNewRevocationSnapshot } from "@/lib/policy";

const revokeSchema = z.object({
  reason: z.string().min(1).max(200).default("Revoked by owner"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;

  const { id } = await context.params;
  const body = await req.clone().text();
  let reason = "Revoked by owner";
  if (body.trim()) {
    const parsed = await parseJsonBody(req, revokeSchema);
    if (!parsed.ok) return parsed.response;
    reason = parsed.data.reason;
  }

  const db = await getDb();
  const rows = await db.select().from(schema.grants).where(eq(schema.grants.id, id)).limit(1);
  if (!rows[0]) {
    return jsonError("ERR_GRANT_NOT_FOUND", "Grant not found.", 404);
  }

  const ts = nowSec();
  await db
    .update(schema.grants)
    .set({ revokedAt: ts, revokedReason: reason })
    .where(eq(schema.grants.id, id));

  const existingRev = await db
    .select({ id: schema.revocations.id })
    .from(schema.revocations)
    .where(eq(schema.revocations.id, id))
    .limit(1);
  if (existingRev.length === 0) {
    await db.insert(schema.revocations).values({
      id,
      scope: rows[0].group,
      reason,
      ts,
    });
  }

  // Publish updated revocation snapshot immediately so readers pick it up on refresh
  const published = await publishNewRevocationSnapshot();

  return NextResponse.json({
    ok: true,
    grantId: id,
    revokedAt: ts,
    revocationVersion: published.snapshot.version,
    revocationRoot: published.snapshot.root,
    txId: published.txId,
    chainMode: published.chainMode,
  });
}
