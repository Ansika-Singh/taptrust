import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec, parseJsonBody } from "@/lib/api-utils";

const submitPassSchema = z.object({
  pass: z.string().min(20).max(16_000),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  await ensureSeeded();
  const { code } = await context.params;
  const normalized = code.trim().toUpperCase();
  const parsed = await parseJsonBody(req, submitPassSchema);
  if (!parsed.ok) return parsed.response;

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.relay)
    .where(eq(schema.relay.code, normalized))
    .limit(1);

  const entry = rows[0];
  if (!entry) {
    return jsonError("ERR_RELAY_NOT_FOUND", "Relay code not found.", 404);
  }
  if (entry.expiresAt < nowSec()) {
    return jsonError("ERR_RELAY_EXPIRED", "Relay code expired.", 410);
  }
  if (entry.consumedAt || entry.passJson) {
    return jsonError("ERR_RELAY_USED", "A pass was already submitted for this code.", 409);
  }

  await db
    .update(schema.relay)
    .set({ passJson: { envelope: parsed.data.pass } })
    .where(eq(schema.relay.code, normalized));

  return NextResponse.json({ ok: true, code: normalized });
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> },
) {
  await ensureSeeded();
  const { code } = await context.params;
  const normalized = code.trim().toUpperCase();
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.relay)
    .where(eq(schema.relay.code, normalized))
    .limit(1);

  const entry = rows[0];
  if (!entry) {
    return jsonError("ERR_RELAY_NOT_FOUND", "Relay code not found.", 404);
  }
  if (entry.expiresAt < nowSec()) {
    return jsonError("ERR_RELAY_EXPIRED", "Relay code expired.", 410);
  }
  if (entry.consumedAt) {
    return NextResponse.json({ ready: false, consumed: true });
  }
  if (!entry.passJson) {
    return NextResponse.json({ ready: false, consumed: false });
  }

  // Delete-on-read (mark consumed & clear stored pass)
  const pass = entry.passJson.envelope;
  await db
    .update(schema.relay)
    .set({ passJson: null, consumedAt: nowSec() })
    .where(eq(schema.relay.code, normalized));

  return NextResponse.json({ ready: true, pass });
}
