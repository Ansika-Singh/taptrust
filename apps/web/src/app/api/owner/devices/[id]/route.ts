import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec, requireOwner } from "@/lib/api-utils";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const { id } = await context.params;
  const db = await getDb();
  const rows = await db.select().from(schema.devices).where(eq(schema.devices.id, id)).limit(1);
  const device = rows[0];
  if (!device) {
    return jsonError("ERR_DEVICE_NOT_FOUND", "Device not found.", 404);
  }

  const pairingRows = await db
    .select()
    .from(schema.pairings)
    .where(eq(schema.pairings.deviceId, id))
    .orderBy(desc(schema.pairings.expiresAt));
  const activePairing = pairingRows.find((p) => p.expiresAt > nowSec()) ?? null;

  const recentEvents = await db
    .select()
    .from(schema.events)
    .where(eq(schema.events.deviceId, id))
    .orderBy(desc(schema.events.ts))
    .limit(25);

  const recentSessions = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.deviceId, id))
    .orderBy(desc(schema.sessions.startTs))
    .limit(15);

  const deviceCommands = await db
    .select()
    .from(schema.commands)
    .where(eq(schema.commands.deviceId, id))
    .orderBy(desc(schema.commands.ts))
    .limit(10);

  return NextResponse.json({
    device,
    activePairingCode: activePairing?.code ?? null,
    recentEvents,
    recentSessions,
    commands: deviceCommands,
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  const { id } = await context.params;
  const db = await getDb();
  await db.delete(schema.devices).where(eq(schema.devices.id, id));
  return NextResponse.json({ ok: true, id });
}
