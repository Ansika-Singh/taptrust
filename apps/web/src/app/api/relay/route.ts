import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { checkRateLimit, clientKey, jsonError, nowSec, parseJsonBody, randomCode } from "@/lib/api-utils";

const createRelaySchema = z.object({
  deviceId: z.string().min(2).max(128),
  challenge: z.string().min(20).max(8000),
});

export async function POST(req: Request) {
  await ensureSeeded();
  if (!checkRateLimit(clientKey(req, "relay-open"), 60, 2)) {
    return jsonError("ERR_RATE_LIMIT", "Too many relay requests.", 429);
  }
  const parsed = await parseJsonBody(req, createRelaySchema);
  if (!parsed.ok) return parsed.response;

  const db = await getDb();
  const devRows = await db
    .select({ id: schema.devices.id, pubkey: schema.devices.pubkey })
    .from(schema.devices)
    .where(eq(schema.devices.id, parsed.data.deviceId))
    .limit(1);
  if (!devRows[0]) {
    return jsonError("ERR_DEVICE_NOT_FOUND", "Unknown device.", 404);
  }

  let code = randomCode(6);
  // Rare collision retry
  for (let i = 0; i < 3; i++) {
    const existing = await db
      .select({ code: schema.relay.code })
      .from(schema.relay)
      .where(eq(schema.relay.code, code))
      .limit(1);
    if (existing.length === 0) break;
    code = randomCode(6);
  }

  const expiresAt = nowSec() + 90;
  await db.insert(schema.relay).values({
    code,
    deviceId: parsed.data.deviceId,
    challengeJson: {
      envelope: parsed.data.challenge,
      devicePub: devRows[0].pubkey ?? undefined,
    },
    passJson: null,
    expiresAt,
    consumedAt: null,
  });

  return NextResponse.json({ code, expiresAt, ttlSec: 90 });
}
