import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec, parseJsonBody } from "@/lib/api-utils";
import { buildSignedDevicePolicyBundle } from "@/lib/policy";

const pairSchema = z.object({
  code: z.string().min(4).max(32),
  devicePub: z.string().min(32).max(128),
  fw: z.string().min(1).max(64).default("sim-1.0.0"),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const parsed = await parseJsonBody(req, pairSchema);
  if (!parsed.ok) return parsed.response;

  const code = parsed.data.code.trim().toUpperCase();
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.pairings)
    .where(eq(schema.pairings.code, code))
    .limit(1);

  const pairing = rows[0];
  if (!pairing) {
    return jsonError("ERR_PAIRING_NOT_FOUND", "Invalid pairing code.", 404);
  }
  const now = nowSec();
  if (pairing.expiresAt < now) {
    return jsonError("ERR_PAIRING_EXPIRED", "Pairing code has expired.", 410);
  }
  // Allow re-pairing with seeded demo codes if needed? Better: mark usedAt on first non-demo pair.
  // For usability during demos when reopening the simulated reader in a new browser profile,
  // we allow pairing code reuse for simulated devices while updating the active device pubkey.
  const devRows = await db
    .select()
    .from(schema.devices)
    .where(eq(schema.devices.id, pairing.deviceId))
    .limit(1);
  const device = devRows[0];
  if (!device) {
    return jsonError("ERR_DEVICE_NOT_FOUND", "Device linked to pairing code not found.", 404);
  }
  if (pairing.usedAt && !device.simulated) {
    return jsonError("ERR_PAIRING_USED", "Pairing code has already been used.", 409);
  }

  await db
    .update(schema.devices)
    .set({
      pubkey: parsed.data.devicePub,
      fwVersion: parsed.data.fw,
      status: "online",
      lastSeen: now,
    })
    .where(eq(schema.devices.id, device.id));

  await db
    .update(schema.pairings)
    .set({ usedAt: now })
    .where(eq(schema.pairings.code, code));

  const bundle = await buildSignedDevicePolicyBundle(device.id);

  return NextResponse.json({
    deviceId: device.id,
    name: device.name,
    type: device.type,
    simulated: device.simulated,
    tariff: device.tariffJson,
    policyBundle: bundle?.envelope ?? null,
    policyPayload: bundle?.payload ?? null,
  });
}
