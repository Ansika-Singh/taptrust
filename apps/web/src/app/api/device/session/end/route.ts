import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec } from "@/lib/api-utils";
import { authenticateDeviceRequest } from "@/lib/device-auth";
import { computeMeteredAmountPaise, computeUnitsFromDuration } from "@/lib/payments";

const endSchema = z.object({
  sessionId: z.string().min(4).max(128),
  units: z.number().nonnegative().optional(),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const rawBody = await req.text();
  const auth = await authenticateDeviceRequest(req, "/api/device/session/end", rawBody);
  if (!auth.ok) return auth.response;

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return jsonError("ERR_BAD_JSON", "Invalid JSON.", 400);
  }
  const parsed = endSchema.safeParse(json);
  if (!parsed.success) {
    return jsonError("ERR_VALIDATION", "sessionId is required.", 400);
  }

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, parsed.data.sessionId))
    .limit(1);
  const session = rows[0];
  if (!session || session.deviceId !== auth.device.id) {
    return jsonError("ERR_SESSION_NOT_FOUND", "Session not found for this device.", 404);
  }

  const endTs = nowSec();
  const durationSec = Math.max(1, endTs - session.startTs);
  const tariff = auth.device.tariffJson ?? {
    unit: session.unit,
    ratePaise: session.unit === "kwh" ? 1200 : 200,
    minChargePaise: session.unit === "kwh" ? 2000 : 500,
  };
  const units = computeUnitsFromDuration(session.unit, durationSec, parsed.data.units ?? Number(session.units));
  const amountPaise = computeMeteredAmountPaise(tariff, units);

  await db
    .update(schema.sessions)
    .set({
      endTs,
      units: String(units),
      amountPaise,
      status: "awaiting_payment",
    })
    .where(eq(schema.sessions.id, session.id));

  return NextResponse.json({
    ok: true,
    sessionId: session.id,
    endTs,
    durationSec,
    units,
    unit: session.unit,
    amountPaise,
    status: "awaiting_payment",
  });
}
