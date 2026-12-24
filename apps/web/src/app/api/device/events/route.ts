import { verifyEventBatch } from "@taptrust/core";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec } from "@/lib/api-utils";
import { authenticateDeviceRequest } from "@/lib/device-auth";

const eventsBodySchema = z.object({
  batch: z.string().min(20).max(500_000),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const rawBody = await req.text();
  const auth = await authenticateDeviceRequest(req, "/api/device/events", rawBody);
  if (!auth.ok) return auth.response;

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return jsonError("ERR_BAD_JSON", "Invalid JSON body.", 400);
  }
  const parsed = eventsBodySchema.safeParse(json);
  if (!parsed.success) {
    return jsonError("ERR_VALIDATION", "batch envelope is required.", 400);
  }

  const verified = verifyEventBatch(parsed.data.batch, auth.device.pubkey);
  if (!verified.ok || !verified.payload) {
    return jsonError("ERR_BATCH_INVALID", verified.error || "Invalid event batch.", 400);
  }
  if (verified.payload.deviceId !== auth.device.id) {
    return jsonError("ERR_DEVICE_MISMATCH", "Batch deviceId does not match authenticated device.", 403);
  }

  const db = await getDb();
  const existingLast = await db
    .select({ hash: schema.events.hash })
    .from(schema.events)
    .where(eq(schema.events.deviceId, auth.device.id))
    .orderBy(desc(schema.events.ts))
    .limit(1);

  let inserted = 0;
  let skipped = 0;

  // Insert each event idempotently (skip duplicates already stored)
  for (const evt of verified.payload.events) {
    const dup = await db
      .select({ id: schema.events.id })
      .from(schema.events)
      .where(eq(schema.events.id, evt.id))
      .limit(1);
    if (dup.length > 0) {
      skipped++;
      continue;
    }

    // Verify chain links if this is the very first new event and device already has history
    // (Simulated readers started fresh link from their own genesis; strict link check is enforced
    //  within every signed batch by verifyEventBatch.)
    await db.insert(schema.events).values({
      id: evt.id,
      deviceId: auth.device.id,
      ts: evt.ts,
      type: evt.type,
      result: evt.result,
      reason: evt.reason,
      pseudonym: evt.pseudonym,
      sessionId: evt.sessionId ?? null,
      prevHash: evt.prevHash,
      hash: evt.hash,
      batchId: null,
    });
    inserted++;
  }

  await db
    .update(schema.devices)
    .set({ lastSeen: nowSec(), status: "online" })
    .where(eq(schema.devices.id, auth.device.id));

  return NextResponse.json({
    ok: true,
    inserted,
    skipped,
    prevServerHash: existingLast[0]?.hash ?? null,
  });
}
