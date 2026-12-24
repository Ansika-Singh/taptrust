import { signReceipt, sha256Hex, type ReceiptPayload } from "@taptrust/core";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { jsonError, nowSec } from "@/lib/api-utils";
import { getServerConfig } from "@/lib/env";
import { getPaymentProvider } from "@/lib/payments";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sigHeader = req.headers.get("x-razorpay-signature");

  let provider;
  try {
    provider = getPaymentProvider();
  } catch (err) {
    return jsonError(
      "ERR_PAYMENT_CONFIG",
      err instanceof Error ? err.message : "Payment provider error.",
      500,
    );
  }

  if (!provider.verifyWebhook(rawBody, sigHeader)) {
    return jsonError("ERR_WEBHOOK_SIG", "Invalid payment webhook signature.", 400);
  }

  let body: {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } };
  };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonError("ERR_BAD_JSON", "Invalid webhook JSON.", 400);
  }

  const orderId = body.payload?.payment?.entity?.order_id;
  const paymentRef = body.payload?.payment?.entity?.id ?? orderId ?? "webhook_paid";
  if (!orderId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const db = await getDb();
  const payRows = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.intentId, orderId))
    .limit(1);
  const payment = payRows[0];
  if (!payment) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const sessRows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, payment.sessionId))
    .limit(1);
  const session = sessRows[0];
  if (!session) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const cfg = getServerConfig();
  const receiptPayload: ReceiptPayload = {
    v: 1,
    typ: "taptrust.receipt",
    sessionId: session.id,
    deviceId: session.deviceId,
    pseudonym: session.pseudonym,
    start: session.startTs,
    end: session.endTs ?? nowSec(),
    units: Number(session.units || 1),
    unit: session.unit,
    amountPaise: payment.amountPaise,
    currency: "INR",
    provider: payment.provider,
    paymentRef,
  };
  const receiptEnvelope = signReceipt(receiptPayload, cfg.policy.privateKey);
  const receiptHash = sha256Hex(receiptEnvelope);

  await db.update(schema.payments).set({ status: "paid" }).where(eq(schema.payments.id, payment.id));
  await db
    .update(schema.sessions)
    .set({
      status: "closed",
      paymentRef,
      receiptJson: {
        envelope: receiptEnvelope,
        hash: receiptHash,
        payload: receiptPayload as unknown as Record<string, unknown>,
      },
    })
    .where(eq(schema.sessions.id, session.id));

  return NextResponse.json({ ok: true, sessionId: session.id, receiptHash });
}
