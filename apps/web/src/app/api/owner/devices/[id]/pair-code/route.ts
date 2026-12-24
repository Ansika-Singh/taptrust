import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { jsonError, nowSec, randomCode, requireOwner } from "@/lib/api-utils";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;

  const { id } = await context.params;
  const db = await getDb();
  const rows = await db.select().from(schema.devices).where(eq(schema.devices.id, id)).limit(1);
  if (!rows[0]) {
    return jsonError("ERR_DEVICE_NOT_FOUND", "Device not found.", 404);
  }

  const code = randomCode(8);
  const expiresAt = nowSec() + 86400 * 7;
  await db.insert(schema.pairings).values({
    code,
    deviceId: id,
    expiresAt,
    usedAt: null,
  });

  return NextResponse.json({ ok: true, deviceId: id, code, expiresAt });
}
