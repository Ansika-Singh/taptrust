import { desc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { nowSec, parseJsonBody, randomCode, requireOwner } from "@/lib/api-utils";

const inviteSchema = z.object({
  group: z.string().min(2).max(64),
  deviceIds: z.array(z.string()).default([]),
  kind: z.enum(["member", "guest"]).default("member"),
  maxUses: z.number().int().min(1).max(1000).default(1),
  grantTtlSec: z.number().int().min(300).max(86400 * 365).default(86400 * 30),
  expiresInSec: z.number().int().min(300).max(86400 * 90).default(86400 * 7),
});

export async function GET(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const db = await getDb();
  const rows = await db.select().from(schema.invites).orderBy(desc(schema.invites.createdAt));
  return NextResponse.json({ invites: rows });
}

export async function POST(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const parsed = await parseJsonBody(req, inviteSchema);
  if (!parsed.ok) return parsed.response;

  const token = `INV-${randomCode(4)}-${randomCode(4)}`;
  const now = nowSec();
  const invite = {
    token,
    group: parsed.data.group,
    deviceIds: parsed.data.deviceIds,
    kind: parsed.data.kind,
    maxUses: parsed.data.kind === "guest" ? 1 : parsed.data.maxUses,
    uses: 0,
    grantTtlSec: parsed.data.kind === "guest" ? Math.min(parsed.data.grantTtlSec, 86400) : parsed.data.grantTtlSec,
    expiresAt: now + parsed.data.expiresInSec,
    createdAt: now,
  };

  const db = await getDb();
  await db.insert(schema.invites).values(invite);

  return NextResponse.json({ ok: true, invite, joinPath: `/wallet/join?token=${token}` }, { status: 201 });
}
