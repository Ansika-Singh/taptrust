import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { nowSec } from "@/lib/api-utils";
import { authenticateDeviceRequest } from "@/lib/device-auth";

export async function POST(req: Request) {
  await ensureSeeded();
  const rawBody = await req.text();
  const auth = await authenticateDeviceRequest(req, "/api/device/heartbeat", rawBody);
  if (!auth.ok) return auth.response;

  const ts = nowSec();
  const db = await getDb();
  await db
    .update(schema.devices)
    .set({ lastSeen: ts, status: "online" })
    .where(eq(schema.devices.id, auth.device.id));

  return NextResponse.json({ ok: true, deviceId: auth.device.id, ts });
}
