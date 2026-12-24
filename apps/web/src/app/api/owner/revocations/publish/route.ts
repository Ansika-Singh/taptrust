import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/db/ensure-seeded";
import { requireOwner } from "@/lib/api-utils";
import { publishNewRevocationSnapshot } from "@/lib/policy";

export async function POST(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const published = await publishNewRevocationSnapshot();
  return NextResponse.json({ ok: true, ...published });
}
