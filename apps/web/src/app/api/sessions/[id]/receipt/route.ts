import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const { id } = await context.params;
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, id))
    .limit(1);

  const session = rows[0];
  if (!session) {
    return jsonError("ERR_SESSION_NOT_FOUND", "Session not found.", 404);
  }
  return NextResponse.json({
    sessionId: session.id,
    deviceId: session.deviceId,
    pseudonym: session.pseudonym,
    startTs: session.startTs,
    endTs: session.endTs,
    unit: session.unit,
    units: Number(session.units),
    amountPaise: session.amountPaise,
    status: session.status,
    paymentRef: session.paymentRef,
    receipt: session.receiptJson?.envelope ?? null,
    receiptHash: session.receiptJson?.hash ?? null,
    receiptPayload: session.receiptJson?.payload ?? null,
  });
}
