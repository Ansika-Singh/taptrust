import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec } from "@/lib/api-utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> },
) {
  await ensureSeeded();
  const { code } = await context.params;
  const normalized = code.trim().toUpperCase();
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.relay)
    .where(eq(schema.relay.code, normalized))
    .limit(1);

  const entry = rows[0];
  if (!entry) {
    return jsonError("ERR_RELAY_NOT_FOUND", "Relay code not found.", 404);
  }
  if (entry.expiresAt < nowSec()) {
    return jsonError("ERR_RELAY_EXPIRED", "Relay code has expired. Refresh the reader.", 410);
  }
  if (entry.consumedAt) {
    return jsonError("ERR_RELAY_CONSUMED", "Relay code has already been used.", 410);
  }

  const devRows = await db
    .select({
      name: schema.devices.name,
      type: schema.devices.type,
      pubkey: schema.devices.pubkey,
      simulated: schema.devices.simulated,
      tariffJson: schema.devices.tariffJson,
    })
    .from(schema.devices)
    .where(eq(schema.devices.id, entry.deviceId))
    .limit(1);

  return NextResponse.json({
    code: entry.code,
    deviceId: entry.deviceId,
    deviceName: devRows[0]?.name ?? entry.deviceId,
    deviceType: devRows[0]?.type ?? "door",
    devicePub: entry.challengeJson.devicePub ?? devRows[0]?.pubkey ?? null,
    simulated: devRows[0]?.simulated ?? true,
    tariff: devRows[0]?.tariffJson ?? null,
    challenge: entry.challengeJson.envelope,
    expiresAt: entry.expiresAt,
  });
}
