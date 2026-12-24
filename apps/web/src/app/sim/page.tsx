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
      <main className="tt-container flex-1 py-8 lg:py-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#DFDDD4] pb-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
              Edge Hardware Simulator
            </div>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#141619]">
              Simulated Edge Readers
            </h1>
            <p className="mt-1 text-sm text-[#525866]">
              Simulated reader (browser). Same verification code as the ESP32 firmware.
            </p>
          </div>
          <Badge tone="amber">
            <Radio className="h-3.5 w-3.5" /> Browser Simulator
          </Badge>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {devices.map((d) => {
            const Icon = TYPE_ICON[d.type] ?? Radio;
            const pair = pairings.find((p) => p.deviceId === d.id);
            return (
              <div key={d.id} className="tt-card flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4F3EF] text-[#141619]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="text-lg font-bold text-[#141619]">{d.name}</h2>
                        <div className="font-mono text-xs text-[#6C7382]">{d.id}</div>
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

                <div className="mt-6 flex items-center justify-between border-t border-[#ECEAE3] pt-4">
                  <div className="text-sm text-[#525866]">
                    Pairing code:{" "}
                    <code className="rounded bg-[#F4F3EF] border border-[#DFDDD4] px-2 py-0.5 font-semibold text-[#141619]">
                      {pair?.code ?? "—"}
                    </code>
                  </div>
                  <Link href={`/sim/reader/${d.id}`} className="tt-btn-primary py-2 text-sm">
                    Launch Reader <ArrowRight className="h-4 w-4" />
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
