import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError } from "@/lib/api-utils";
import { authenticateDeviceRequest } from "@/lib/device-auth";

const usageSchema = z.object({
  sessionId: z.string().min(4).max(128),
  units: z.number().nonnegative(),
});

export async function POST(req: Request) {
  await ensureSeeded();
  const rawBody = await req.text();
  const auth = await authenticateDeviceRequest(req, "/api/device/usage", rawBody);
  if (!auth.ok) return auth.response;

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return jsonError("ERR_BAD_JSON", "Invalid JSON.", 400);
  }
  const parsed = usageSchema.safeParse(json);
  if (!parsed.success) {
    return jsonError("ERR_VALIDATION", "sessionId and units are required.", 400);
  }

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, parsed.data.sessionId))
    .limit(1);
  if (!rows[0] || rows[0].deviceId !== auth.device.id) {
    return jsonError("ERR_SESSION_NOT_FOUND", "Session not found.", 404);
  }

  await db
    .update(schema.sessions)
    .set({ units: String(parsed.data.units) })
    .where(eq(schema.sessions.id, parsed.data.sessionId));

  return NextResponse.json({ ok: true, sessionId: parsed.data.sessionId, units: parsed.data.units });
}
