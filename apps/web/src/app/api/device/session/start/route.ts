import * as crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec } from "@/lib/api-utils";
import { authenticateDeviceRequest } from "@/lib/device-auth";

const startSchema = z.object({
  sessionId: z.string().min(4).max(128).optional(),
  pseudonym: z.string().min(4).max(64),
  unit: z.enum(["minute", "kwh"]).optional(),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const rawBody = await req.text();
  const auth = await authenticateDeviceRequest(req, "/api/device/session/start", rawBody);
  if (!auth.ok) return auth.response;

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return jsonError("ERR_BAD_JSON", "Invalid JSON.", 400);
  }
  const parsed = startSchema.safeParse(json);
  if (!parsed.success) {
    return jsonError("ERR_VALIDATION", "pseudonym is required.", 400);
  }

  const unit = parsed.data.unit ?? auth.device.tariffJson?.unit ?? "minute";
  const sessionId = parsed.data.sessionId ?? `sess_${crypto.randomBytes(6).toString("hex")}`;
  const startTs = nowSec();

  const db = await getDb();
  await db.insert(schema.sessions).values({
    id: sessionId,
    deviceId: auth.device.id,
    pseudonym: parsed.data.pseudonym,
    startTs,
    endTs: null,
    unit,
    units: "0",
    amountPaise: null,
    status: "active",
    receiptJson: null,
    paymentRef: null,
  });

  return NextResponse.json({ ok: true, sessionId, startTs, unit, tariff: auth.device.tariffJson });
}
