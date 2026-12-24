import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { authenticateDeviceRequest } from "@/lib/device-auth";

export async function GET(req: Request) {
  await ensureSeeded();
  const auth = await authenticateDeviceRequest(req, "/api/device/commands", "");
  if (!auth.ok) return auth.response;

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.commands)
    .where(and(eq(schema.commands.deviceId, auth.device.id), eq(schema.commands.status, "pending")))
    .orderBy(asc(schema.commands.ts));

  return NextResponse.json({ commands: rows });
}
