import { desc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { requireOwner } from "@/lib/api-utils";
import { getServerConfig } from "@/lib/env";

export async function GET(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const db = await getDb();
  const sessions = await db.select().from(schema.sessions).orderBy(desc(schema.sessions.startTs));
  const payments = await db.select().from(schema.payments).orderBy(desc(schema.payments.ts));
  const devices = await db.select().from(schema.devices);

  const paidPayments = payments.filter((p) => p.status === "paid");
  const totalRevenuePaise = paidPayments.reduce((sum, p) => sum + p.amountPaise, 0);
  const pendingPaise = sessions
    .filter((s) => s.status === "awaiting_payment")
    .reduce((sum, s) => sum + (s.amountPaise ?? 0), 0);

  const byDevice: Record<string, { name: string; sessions: number; revenuePaise: number }> = {};
  for (const d of devices) {
    if (d.tariffJson) {
      byDevice[d.id] = { name: d.name, sessions: 0, revenuePaise: 0 };
    }
  }
  for (const s of sessions) {
    const entry = byDevice[s.deviceId] ?? { name: s.deviceId, sessions: 0, revenuePaise: 0 };
    entry.sessions += 1;
    if (s.status === "paid" || s.status === "closed") {
      entry.revenuePaise += s.amountPaise ?? 0;
    }
    byDevice[s.deviceId] = entry;
  }

  return NextResponse.json({
    paymentProvider: getServerConfig().paymentProvider,
    summary: {
      totalRevenuePaise,
      pendingPaise,
      totalSessions: sessions.length,
      closedSessions: sessions.filter((s) => s.status === "closed" || s.status === "paid").length,
      activeSessions: sessions.filter((s) => s.status === "active").length,
    },
    byDevice,
    sessions,
    payments,
  });
}
