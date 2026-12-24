import * as crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec, parseJsonBody } from "@/lib/api-utils";
import { computeMeteredAmountPaise, getPaymentProvider } from "@/lib/payments";

const intentSchema = z.object({
  sessionId: z.string().min(2).max(128),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const parsed = await parseJsonBody(req, intentSchema);
  if (!parsed.ok) return parsed.response;

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, parsed.data.sessionId))
    .limit(1);
  const session = rows[0];
  if (!session) {
    return jsonError("ERR_SESSION_NOT_FOUND", "Session not found.", 404);
  }
  if (session.status === "paid" || session.status === "closed") {
    return jsonError("ERR_ALREADY_PAID", "Session is already paid.", 409);
  }

  const devRows = await db
    .select()
    .from(schema.devices)
    .where(eq(schema.devices.id, session.deviceId))
    .limit(1);
  const device = devRows[0];
  const tariff = device?.tariffJson ?? {
    unit: session.unit,
    ratePaise: session.unit === "kwh" ? 1200 : 200,
    minChargePaise: session.unit === "kwh" ? 2000 : 500,
  };

  const amountPaise =
    session.amountPaise ?? computeMeteredAmountPaise(tariff, Number(session.units || 1));

  let provider;
  try {
    provider = getPaymentProvider();
  } catch (err) {
    return jsonError(
      "ERR_PAYMENT_CONFIG",
      err instanceof Error ? err.message : "Payment provider configuration error.",
      500,
    );
  }

  const intent = await provider.createIntent({
    sessionId: session.id,
    amountPaise,
    deviceName: device?.name ?? session.deviceId,
  });

  await db.insert(schema.payments).values({
    id: `pay_${crypto.randomBytes(6).toString("hex")}`,
    sessionId: session.id,
    provider: intent.provider,
    intentId: intent.intentId,
    status: "pending",
    amountPaise,
    ts: nowSec(),
  });

  await db
    .update(schema.sessions)
    .set({ amountPaise, status: "awaiting_payment" })
    .where(eq(schema.sessions.id, session.id));

  return NextResponse.json(intent);
}
