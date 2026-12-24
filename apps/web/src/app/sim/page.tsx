import Link from "next/link";
import { Radio, DoorOpen, Lock, Zap, FlaskConical, ArrowRight } from "lucide-react";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/UiBits";
import { getServerConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

const TYPE_ICON = {
  door: DoorOpen,
  locker: Lock,
  charger: Zap,
  lab: FlaskConical,
};

export default async function SimReadersPage() {
  await ensureSeeded();
  const db = await getDb();
  const devices = await db.select().from(schema.devices);
  const pairings = await db.select().from(schema.pairings);
  const cfg = getServerConfig();

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav chainMode={cfg.chainMode} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#E8EEF9]">Simulated Edge Readers</h1>
            <p className="mt-1 text-sm text-[#93A3BF]">
              Simulated reader (browser). Same verification code as the ESP32 firmware.
            </p>
          </div>
          <Badge tone="amber">
            <Radio className="h-3.5 w-3.5" /> Browser Simulator
          </Badge>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {devices.map((d) => {
            const Icon = TYPE_ICON[d.type] ?? Radio;
            const pair = pairings.find((p) => p.deviceId === d.id);
            return (
              <div key={d.id} className="tt-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#25345A] bg-[#16223B] text-[#2DD4BF]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="font-semibold text-[#E8EEF9]">{d.name}</h2>
                        <div className="font-mono text-xs text-[#6E80A3]">{d.id}</div>
                      </div>
                    </div>
                    <Badge tone={d.status === "online" ? "teal" : "muted"}>{d.status}</Badge>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
                    {d.policyJson.required.map((r) => (
                      <Badge key={r.claim} tone="teal">
                        {r.claim}={String(r.eq)}
                      </Badge>
                    ))}
                    {d.policyJson.needGrant ? (
                      <Badge tone="violet">grant: {d.policyJson.needGrant.group}</Badge>
                    ) : null}
                    {d.tariffJson ? (
                      <Badge tone="amber">
                        ₹{(d.tariffJson.ratePaise / 100).toFixed(0)}/{d.tariffJson.unit}
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#25345A] pt-4">
                  <div className="text-xs text-[#93A3BF]">
                    Pairing code:{" "}
                    <code className="rounded bg-[#0D1527] px-1.5 py-0.5 text-[#E8EEF9]">
                      {pair?.code ?? "—"}
                    </code>
                  </div>
                  <Link href={`/sim/reader/${d.id}`} className="tt-btn-primary py-2 text-xs">
                    Launch Reader <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
