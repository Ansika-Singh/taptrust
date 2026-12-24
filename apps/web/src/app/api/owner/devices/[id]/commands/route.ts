import * as crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { jsonError, nowSec, parseJsonBody, requireOwner } from "@/lib/api-utils";

const cmdSchema = z.object({
  type: z.enum(["UNLOCK", "LOCK", "REFRESH_POLICY", "END_SESSION"]),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;

  const { id } = await context.params;
  const parsed = await parseJsonBody(req, cmdSchema);
  if (!parsed.ok) return parsed.response;

  const db = await getDb();
  const rows = await db.select().from(schema.devices).where(eq(schema.devices.id, id)).limit(1);
  if (!rows[0]) {
    return jsonError("ERR_DEVICE_NOT_FOUND", "Device not found.", 404);
  }

  const cmdId = `cmd_${crypto.randomBytes(6).toString("hex")}`;
  const ts = nowSec();
  await db.insert(schema.commands).values({
    id: cmdId,
    deviceId: id,
    type: parsed.data.type,
    status: "pending",
    ts,
  });

  return NextResponse.json({ ok: true, command: { id: cmdId, deviceId: id, type: parsed.data.type, status: "pending", ts } });
}
