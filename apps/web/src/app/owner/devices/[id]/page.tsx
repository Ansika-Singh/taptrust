"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Unlock, Lock, Save, Radio, ShieldCheck } from "lucide-react";
import type { PolicyRules, Tariff } from "@taptrust/core";
import { OwnerShell } from "@/components/OwnerShell";
import { Badge, formatTimestamp } from "@/components/UiBits";

interface DeviceDetail {
  device: {
    id: string;
    name: string;
    type: string;
    status: string;
    policyVersion: number;
    policyJson: PolicyRules;
    tariffJson: Tariff | null;
    simulated: boolean;
  };
  activePairingCode: string | null;
  recentEvents: { id: string; ts: number; type: string; result: string; reason: string; pseudonym: string }[];
}

export default function OwnerDeviceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<DeviceDetail | null>(null);
  const [claim18, setClaim18] = useState(true);
  const [claim21, setClaim21] = useState(false);
  const [group, setGroup] = useState("");
  const [relayPulseMs, setRelayPulseMs] = useState(3000);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/owner/devices/${params.id}`);
    if (res.status === 401) {
      router.replace("/owner");
      return;
    }
    if (!res.ok) return;
    const d = (await res.json()) as DeviceDetail;
    setData(d);
    setClaim18(d.device.policyJson.required.some((r) => r.claim === "ageOver18" && r.eq === true));
    setClaim21(d.device.policyJson.required.some((r) => r.claim === "ageOver21" && r.eq === true));
    setGroup(d.device.policyJson.needGrant?.group ?? "");
    setRelayPulseMs(d.device.policyJson.relayPulseMs || 3000);
  }, [params.id, router]);

  useEffect(() => {
    load();
  }, [load]);

  async function savePolicy() {
    if (!data) return;
    const required = [];
    if (claim18) required.push({ claim: "ageOver18", eq: true });
    if (claim21) required.push({ claim: "ageOver21", eq: true });

    const rules: PolicyRules = {
      required,
      needGrant: group.trim() ? { group: group.trim() } : null,
      timeWindow: data.device.policyJson.timeWindow,
      requireLiveCheck: false,
      relayPulseMs,
    };

    const res = await fetch(`/api/owner/devices/${params.id}/policy`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rules }),
    });
    if (res.ok) {
      const out = await res.json();
      setMsg(`Policy updated to v${out.policyVersion}. Send REFRESH_POLICY command to push.`);
      await load();
    }
  }

  async function sendCommand(type: "UNLOCK" | "LOCK" | "REFRESH_POLICY" | "END_SESSION") {
    const res = await fetch(`/api/owner/devices/${params.id}/commands`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
    });
    if (res.ok) {
      setMsg(`Queued remote command: ${type}`);
    }
  }

  async function rotatePairingCode() {
    const res = await fetch(`/api/owner/devices/${params.id}/pair-code`, { method: "POST" });
    if (res.ok) {
      const out = await res.json();
      setMsg(`Generated new pairing code: ${out.code}`);
      await load();
    }
  }

  if (!data) {
    return (
      <OwnerShell>
        <div className="tt-card p-10 text-center text-sm text-[#525866]">Loading device…</div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell>
      <Link href="/owner/devices" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#525866] hover:text-[#141619]">
        <ArrowLeft className="h-4 w-4" /> Back to Devices
      </Link>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#141619]">{data.device.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#525866]">
            <code className="rounded bg-white border border-[#DFDDD4] px-2 py-0.5 text-[#141619]">
              {data.device.id}
            </code>
            <Badge tone="teal">Policy v{data.device.policyVersion}</Badge>
            <Badge tone="amber">Pairing: {data.activePairingCode ?? "None"}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={rotatePairingCode} className="tt-btn-secondary py-2 text-sm">
            New Pairing Code
          </button>
          <Link href={`/sim/reader/${data.device.id}`} className="tt-btn-primary py-2 text-sm">
            <Radio className="h-4 w-4" /> Open Reader
          </Link>
        </div>
      </div>

      {msg ? (
        <div className="mb-5 rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] px-4 py-3 text-sm font-medium text-[#0F5132]">
          {msg}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="tt-card p-6 lg:col-span-7">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#141619]">
            <ShieldCheck className="h-5 w-5 text-[#0F5132]" /> Access Policy
          </h2>
          <div className="mt-4 space-y-4 text-sm">
            <label className="flex items-center gap-2.5 font-medium text-[#141619]">
              <input
                type="checkbox"
                checked={claim18}
                onChange={(e) => setClaim18(e.target.checked)}
                className="h-4 w-4 accent-[#0F5132]"
              />
              Require <code>ageOver18 = true</code>
            </label>
            <label className="flex items-center gap-2.5 font-medium text-[#141619]">
              <input
                type="checkbox"
                checked={claim21}
                onChange={(e) => setClaim21(e.target.checked)}
                className="h-4 w-4 accent-[#0F5132]"
              />
              Require <code>ageOver21 = true</code>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#525866]">
                  Required Grant Group (empty = open)
                </label>
                <input
                  className="tt-input mt-1.5"
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  placeholder="hostel-a"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525866]">Relay Pulse (ms)</label>
                <input
                  type="number"
                  className="tt-input mt-1.5"
                  value={relayPulseMs}
                  onChange={(e) => setRelayPulseMs(Number(e.target.value))}
                />
              </div>
            </div>
            <button onClick={savePolicy} className="tt-btn-primary text-sm">
              <Save className="h-4 w-4" /> Save &amp; Bump Policy Version
            </button>
          </div>
          <pre className="mt-5 max-h-52 overflow-auto rounded-xl bg-[#141619] p-4 text-xs text-[#E5E7EB]">
            {JSON.stringify(data.device.policyJson, null, 2)}
          </pre>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="tt-card p-6">
            <h2 className="text-lg font-bold text-[#141619]">Remote Commands</h2>
            <p className="mt-1 text-sm text-[#525866]">
              Delivered to the reader on its next 3-second poll.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => sendCommand("REFRESH_POLICY")} className="tt-btn-secondary py-2 text-sm">
                <RefreshCw className="h-4 w-4 text-[#0F5132]" /> Refresh Policy
              </button>
              <button onClick={() => sendCommand("UNLOCK")} className="tt-btn-secondary py-2 text-sm">
                <Unlock className="h-4 w-4 text-[#0F5132]" /> Unlock
              </button>
              <button onClick={() => sendCommand("LOCK")} className="tt-btn-secondary py-2 text-sm">
                <Lock className="h-4 w-4 text-[#8A4B08]" /> Lock
              </button>
            </div>
          </div>

          <div className="tt-card p-6">
            <h2 className="text-lg font-bold text-[#141619]">Recent Events</h2>
            <div className="mt-3 max-h-72 space-y-2 overflow-auto">
              {data.recentEvents.length === 0 ? (
                <div className="text-sm text-[#525866]">No events yet.</div>
              ) : (
                data.recentEvents.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between rounded-lg border border-[#ECEAE3] bg-[#F9F8F5] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#141619]">{e.reason}</span>
                      <div className="text-[11px] text-[#6C7382]">
                        {formatTimestamp(e.ts)} · pseudo {e.pseudonym.slice(0, 8)}
                      </div>
                    </div>
                    <Badge tone={e.result === "GRANTED" ? "teal" : e.result === "DENIED" ? "red" : "muted"}>
                      {e.result}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </OwnerShell>
  );
}
