"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, DoorOpen, Lock, Zap, FlaskConical, ArrowRight, Radio } from "lucide-react";
import { OwnerShell } from "@/components/OwnerShell";
import { Badge, formatTimestamp } from "@/components/UiBits";

interface DeviceRow {
  id: string;
  name: string;
  type: "door" | "locker" | "charger" | "lab";
  status: string;
  policyVersion: number;
  simulated: boolean;
  lastSeen: number | null;
  activePairingCode: string | null;
  stats: { totalEvents: number; grantedCount: number; deniedCount: number };
}

const ICONS = { door: DoorOpen, locker: Lock, charger: Zap, lab: FlaskConical };

export default function OwnerDevicesPage() {
  const router = useRouter();
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<"door" | "locker" | "charger" | "lab">("door");
  const [newGroup, setNewGroup] = useState("hostel-a");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/owner/devices");
    if (res.status === 401) {
      router.replace("/owner");
      return;
    }
    const data = await res.json();
    setDevices(data.devices || []);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/owner/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          type: newType,
          simulated: true,
          needGrantGroup: newGroup.trim() || null,
        }),
      });
      if (res.ok) {
        setNewName("");
        setShowAdd(false);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  const totalGranted = devices.reduce((s, d) => s + d.stats.grantedCount, 0);
  const totalDenied = devices.reduce((s, d) => s + d.stats.deniedCount, 0);

  return (
    <OwnerShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EEF9]">Devices</h1>
          <p className="text-sm text-[#93A3BF]">
            Manage physical &amp; simulated readers, pairing codes, and policy versions.
          </p>
        </div>
        <button onClick={() => setShowAdd(!showAdd)} className="tt-btn-primary text-xs">
          <Plus className="h-4 w-4" /> Add Device
        </button>
      </div>

      {/* Summary Metrics */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="tt-card p-4">
          <div className="text-xs text-[#93A3BF]">Total Readers</div>
          <div className="mt-1 text-2xl font-bold text-[#E8EEF9]">{devices.length}</div>
        </div>
        <div className="tt-card p-4">
          <div className="text-xs text-[#93A3BF]">Granted Checks</div>
          <div className="mt-1 text-2xl font-bold text-[#2DD4BF]">{totalGranted}</div>
        </div>
        <div className="tt-card p-4">
          <div className="text-xs text-[#93A3BF]">Denied Checks</div>
          <div className="mt-1 text-2xl font-bold text-red-300">{totalDenied}</div>
        </div>
      </div>

      {showAdd ? (
        <form onSubmit={handleCreate} className="mb-6 tt-card p-5">
          <h2 className="text-sm font-semibold text-[#E8EEF9]">Register New Reader</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <input
              className="tt-input"
              placeholder="Device name (e.g. Library Door)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <select
              className="tt-input"
              value={newType}
              onChange={(e) => setNewType(e.target.value as "door" | "locker" | "charger" | "lab")}
            >
              <option value="door">Door</option>
              <option value="locker">Locker</option>
              <option value="charger">EV Charger</option>
              <option value="lab">Lab Kit</option>
            </select>
            <input
              className="tt-input"
              placeholder="Required group (optional)"
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value)}
            />
          </div>
          <div className="mt-3 flex gap-2">
            <button type="submit" disabled={busy} className="tt-btn-primary py-2 text-xs">
              Create Device
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="tt-btn-secondary py-2 text-xs">
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="tt-card p-8 text-center text-sm text-[#93A3BF]">Loading devices…</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {devices.map((d) => {
            const Icon = ICONS[d.type] ?? Radio;
            return (
              <div key={d.id} className="tt-card p-5">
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
                  <div className="flex gap-1.5">
                    {d.simulated ? <Badge tone="amber">Simulated</Badge> : null}
                    <Badge tone={d.status === "online" ? "teal" : "muted"}>{d.status}</Badge>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#25345A] bg-[#0D1527] p-3 text-xs">
                  <div>
                    <div className="text-[#6E80A3]">Policy</div>
                    <div className="font-semibold text-[#E8EEF9]">v{d.policyVersion}</div>
                  </div>
                  <div>
                    <div className="text-[#6E80A3]">Pairing Code</div>
                    <code className="font-semibold text-[#2DD4BF]">
                      {d.activePairingCode ?? "—"}
                    </code>
                  </div>
                  <div>
                    <div className="text-[#6E80A3]">Last Seen</div>
                    <div className="text-[#E8EEF9]">{formatTimestamp(d.lastSeen)}</div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#93A3BF]">
                    {d.stats.grantedCount} granted · {d.stats.deniedCount} denied
                  </span>
                  <div className="flex gap-2">
                    <Link href={`/sim/reader/${d.id}`} className="tt-btn-secondary py-1.5 text-xs">
                      Open Reader
                    </Link>
                    <Link href={`/owner/devices/${d.id}`} className="tt-btn-primary py-1.5 text-xs">
                      Configure <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </OwnerShell>
  );
}
