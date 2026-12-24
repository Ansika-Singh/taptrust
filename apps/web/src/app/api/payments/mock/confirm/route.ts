import {
  GENESIS_PREV_HASH,
  createEvent,
  sha256Hex,
  signReceipt,
  type ReceiptPayload,
} from "@taptrust/core";
import * as crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec, parseJsonBody } from "@/lib/api-utils";
import { getServerConfig } from "@/lib/env";
import { MockPaymentProvider } from "@/lib/payments";

const confirmSchema = z.object({
  intentId: z.string().min(2).max(128),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const parsed = await parseJsonBody(req, confirmSchema);
  if (!parsed.ok) return parsed.response;

  const db = await getDb();
  const payRows = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.intentId, parsed.data.intentId))
    .limit(1);
  const payment = payRows[0];
  if (!payment) {
    return jsonError("ERR_PAYMENT_NOT_FOUND", "Payment intent not found.", 404);
  }
  if (payment.provider !== "mock") {
    return jsonError("ERR_PROVIDER_MISMATCH", "Mock confirm only allowed for mock payments.", 400);
  }

  const sessRows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, payment.sessionId))
    .limit(1);
  const session = sessRows[0];
  if (!session) {
    return jsonError("ERR_SESSION_NOT_FOUND", "Session not found.", 404);
  }

  const mock = new MockPaymentProvider();
  const confirmed = await mock.confirm(payment.intentId);
  const endTs = session.endTs ?? nowSec();
  const cfg = getServerConfig();

  const receiptPayload: ReceiptPayload = {
    v: 1,
    typ: "taptrust.receipt",
    sessionId: session.id,
    deviceId: session.deviceId,
    pseudonym: session.pseudonym,
    start: session.startTs,
    end: endTs,
    units: Number(session.units || 1),
    unit: session.unit,
    amountPaise: payment.amountPaise,
    currency: "INR",
    provider: "mock",
    paymentRef: confirmed.paymentRef,
  };
  const receiptEnvelope = signReceipt(receiptPayload, cfg.policy.privateKey);
  const receiptHash = sha256Hex(receiptEnvelope);

  await db
    .update(schema.payments)
    .set({ status: "paid" })
    .where(eq(schema.payments.id, payment.id));

  await db
    .update(schema.sessions)
    .set({
      endTs,
      status: "closed",
      paymentRef: confirmed.paymentRef,
      receiptJson: {
        envelope: receiptEnvelope,
        hash: receiptHash,
        payload: receiptPayload as unknown as Record<string, unknown>,
      },
    })
    .where(eq(schema.sessions.id, session.id));

  // Append SESSION_END event linked to device hash chain containing receipt hash
  const lastEvt = await db
    .select({ hash: schema.events.hash })
    .from(schema.events)
    .where(eq(schema.events.deviceId, session.deviceId))
    .orderBy(desc(schema.events.ts))
    .limit(1);
  const prevHash = lastEvt[0]?.hash ?? GENESIS_PREV_HASH;
  const endEvt = createEvent({
    id: `evt_pay_${crypto.randomBytes(5).toString("hex")}`,
    deviceId: session.deviceId,
    ts: nowSec(),
    type: "SESSION_END",
    result: "INFO",
    reason: `PAID:${receiptHash.slice(0, 12)}`,
    pseudonym: session.pseudonym,
    sessionId: session.id,
    prevHash,
  });

  await db.insert(schema.events).values({
    id: endEvt.id,
    deviceId: endEvt.deviceId,
    ts: endEvt.ts,
    type: endEvt.type,
    result: endEvt.result,
    reason: endEvt.reason,
    pseudonym: endEvt.pseudonym,
    sessionId: endEvt.sessionId,
    prevHash: endEvt.prevHash,
    hash: endEvt.hash,
    batchId: null,
  });

  return NextResponse.json({
    ok: true,
    sessionId: session.id,
    status: "closed",
    paymentRef: confirmed.paymentRef,
    receipt: receiptEnvelope,
    receiptHash,
    receiptPayload,
  });
}
