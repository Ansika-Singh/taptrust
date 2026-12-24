import { ensureSeeded } from "@/db/ensure-seeded";
import { getServerConfig } from "@/lib/env";
import { NextResponse } from "next/server";

export async function GET() {
  await ensureSeeded();
  const cfg = getServerConfig();
  return NextResponse.json({
    ok: true,
    service: "taptrust-web",
    chainMode: cfg.chainMode,
    paymentProvider: cfg.paymentProvider,
    dbMode: process.env.DATABASE_URL?.trim() ? "neon-postgres" : "pglite",
    keysConfigured: cfg.keysConfigured,
    ts: Math.floor(Date.now() / 1000),
  });
}
