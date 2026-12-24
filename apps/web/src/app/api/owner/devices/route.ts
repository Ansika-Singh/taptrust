import { desc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec, parseJsonBody, randomCode, requireOwner } from "@/lib/api-utils";

const createDeviceSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9_-]{3,40}$/)
    .optional(),
  name: z.string().min(2).max(80),
  type: z.enum(["door", "locker", "charger", "lab"]),
  simulated: z.boolean().default(true),
  requiredClaims: z
    .array(z.object({ claim: z.string().min(1), eq: z.union([z.string(), z.number(), z.boolean()]) }))
    .default([{ claim: "ageOver18", eq: true }]),
  needGrantGroup: z.string().nullable().default(null),
  tariff: z
    .object({
      unit: z.enum(["minute", "kwh"]),
      ratePaise: z.number().int().positive(),
      minChargePaise: z.number().int().nonnegative(),
    })
    .nullable()
    .default(null),
});

export async function GET(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const db = await getDb();
  const deviceRows = await db.select().from(schema.devices).orderBy(desc(schema.devices.createdAt));
  const pairingRows = await db.select().from(schema.pairings);
  const eventRows = await db.select().from(schema.events).orderBy(desc(schema.events.ts));

  const devicesWithMeta = deviceRows.map((d) => {
    const devPairings = pairingRows
      .filter((p) => p.deviceId === d.id && p.expiresAt > nowSec())
      .sort((a, b) => b.expiresAt - a.expiresAt);
    const devEvents = eventRows.filter((e) => e.deviceId === d.id);
    const grantedCount = devEvents.filter((e) => e.result === "GRANTED").length;
    const deniedCount = devEvents.filter((e) => e.result === "DENIED").length;
    return {
      ...d,
      activePairingCode: devPairings[0]?.code ?? null,
      stats: { totalEvents: devEvents.length, grantedCount, deniedCount },
    };
  });

  return NextResponse.json({ devices: devicesWithMeta });
}

export async function POST(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const parsed = await parseJsonBody(req, createDeviceSchema);
  if (!parsed.ok) return parsed.response;

  const db = await getDb();
  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 24);
  const id = parsed.data.id ?? `dev_${slug}_${randomCode(3).toLowerCase()}`;
  const now = nowSec();
  const pairingCode = randomCode(8);

  try {
    await db.insert(schema.devices).values({
      id,
      name: parsed.data.name,
      type: parsed.data.type,
      ownerId: "owner_dreamers",
      pubkey: null,
      status: "unpaired",
      policyJson: {
        required: parsed.data.requiredClaims,
        needGrant: parsed.data.needGrantGroup ? { group: parsed.data.needGrantGroup } : null,
        timeWindow: null,
        requireLiveCheck: false,
        relayPulseMs: 3000,
      },
      policyVersion: 1,
      tariffJson: parsed.data.tariff,
      simulated: parsed.data.simulated,
      lastSeen: null,
      fwVersion: parsed.data.simulated ? "sim-1.0.0" : null,
      createdAt: now,
    });

    await db.insert(schema.pairings).values({
      code: pairingCode,
      deviceId: id,
      expiresAt: now + 86400 * 7,
      usedAt: null,
    });
  } catch {
    return jsonError("ERR_DEVICE_EXISTS", "A device with this ID already exists.", 409);
  }

  return NextResponse.json({ id, pairingCode }, { status: 201 });
}
