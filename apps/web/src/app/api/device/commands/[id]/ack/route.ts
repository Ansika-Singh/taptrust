import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError } from "@/lib/api-utils";
import { authenticateDeviceRequest } from "@/lib/device-auth";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const { id } = await context.params;
  const rawBody = await req.text();
  const auth = await authenticateDeviceRequest(req, `/api/device/commands/${id}/ack`, rawBody);
  if (!auth.ok) return auth.response;

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.commands)
    .where(and(eq(schema.commands.id, id), eq(schema.commands.deviceId, auth.device.id)))
    .limit(1);
  if (!rows[0]) {
    return jsonError("ERR_COMMAND_NOT_FOUND", "Command not found.", 404);
  }

  await db.update(schema.commands).set({ status: "acked" }).where(eq(schema.commands.id, id));
  return NextResponse.json({ ok: true, id, status: "acked" });
}
