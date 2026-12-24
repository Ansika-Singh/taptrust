import { asc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { requireOwner } from "@/lib/api-utils";

function csvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const db = await getDb();
  const rows = await db.select().from(schema.events).orderBy(asc(schema.events.ts));

  const header = ["id", "deviceId", "ts", "type", "result", "reason", "pseudonym", "sessionId", "prevHash", "hash", "batchId"].join(",");
  const lines = rows.map((r) =>
    [r.id, r.deviceId, r.ts, r.type, r.result, r.reason, r.pseudonym, r.sessionId, r.prevHash, r.hash, r.batchId]
      .map(csvCell)
      .join(","),
  );
  const csv = [header, ...lines].join("\n") + "\n";

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="taptrust-events.csv"',
    },
  });
}
