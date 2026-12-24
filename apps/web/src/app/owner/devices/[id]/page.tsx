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
        <div className="tt-card p-8 text-center text-sm text-[#93A3BF]">Loading device…</div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell>
      <Link href="/owner/devices" className="mb-4 inline-flex items-center gap-1.5 text-xs text-[#93A3BF] hover:text-[#E8EEF9]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Devices
      </Link>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EEF9]">{data.device.name}</h1>
          <div className="mt-1 flex items-center gap-2 text-xs text-[#93A3BF]">
            <code>{data.device.id}</code>
            <Badge tone="teal">Policy v{data.device.policyVersion}</Badge>
            <Badge tone="amber">Pairing: {data.activePairingCode ?? "None"}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={rotatePairingCode} className="tt-btn-secondary py-2 text-xs">
            New Pairing Code
          </button>
          <Link href={`/sim/reader/${data.device.id}`} className="tt-btn-primary py-2 text-xs">
            <Radio className="h-3.5 w-3.5" /> Open Reader
          </Link>
        </div>
      </div>

      {msg ? (
        <div className="mb-4 rounded-xl border border-[#2DD4BF]/40 bg-[#2DD4BF]/10 px-4 py-2.5 text-xs text-[#2DD4BF]">
          {msg}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Policy Editor */}
        <div className="tt-card p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#E8EEF9]">
            <ShieldCheck className="h-4 w-4 text-[#2DD4BF]" /> Access Policy
          </h2>
          <div className="mt-4 space-y-3 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={claim18}
                onChange={(e) => setClaim18(e.target.checked)}
                className="accent-[#2DD4BF]"
              />
              Require <code>ageOver18 = true</code>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={claim21}
                onChange={(e) => setClaim21(e.target.checked)}
                className="accent-[#2DD4BF]"
              />
              Require <code>ageOver21 = true</code>
            </label>
            <div>
              <label className="block text-xs text-[#93A3BF]">Required Grant Group (empty = open)</label>
              <input
                className="tt-input mt-1"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                placeholder="hostel-a"
              />
            </div>
            <div>
              <label className="block text-xs text-[#93A3BF]">Relay Pulse (ms)</label>
              <input
                type="number"
                className="tt-input mt-1"
                value={relayPulseMs}
                onChange={(e) => setRelayPulseMs(Number(e.target.value))}
              />
            </div>
            <button onClick={savePolicy} className="tt-btn-primary text-xs">
              <Save className="h-3.5 w-3.5" /> Save &amp; Bump Policy Version
            </button>
          </div>
          <pre className="mt-4 max-h-48 overflow-auto rounded-xl border border-[#25345A] bg-[#0D1527] p-3 text-[11px] text-[#93A3BF]">
            {JSON.stringify(data.device.policyJson, null, 2)}
          </pre>
        </div>

        {/* Remote Commands + Events */}
        <div className="space-y-5">
          <div className="tt-card p-5">
            <h2 className="text-base font-semibold text-[#E8EEF9]">Remote Commands</h2>
            <p className="mt-1 text-xs text-[#93A3BF]">
              Delivered to the reader on its next 3-second poll.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => sendCommand("REFRESH_POLICY")} className="tt-btn-secondary py-2 text-xs">
                <RefreshCw className="h-3.5 w-3.5 text-[#2DD4BF]" /> Refresh Policy
              </button>
              <button onClick={() => sendCommand("UNLOCK")} className="tt-btn-secondary py-2 text-xs">
                <Unlock className="h-3.5 w-3.5 text-[#2DD4BF]" /> Unlock
              </button>
              <button onClick={() => sendCommand("LOCK")} className="tt-btn-secondary py-2 text-xs">
                <Lock className="h-3.5 w-3.5 text-[#FBBF24]" /> Lock
              </button>
            </div>
          </div>

          <div className="tt-card p-5">
            <h2 className="text-base font-semibold text-[#E8EEF9]">Recent Events</h2>
            <div className="mt-3 max-h-64 space-y-2 overflow-auto">
              {data.recentEvents.length === 0 ? (
                <div className="text-xs text-[#93A3BF]">No events yet.</div>
              ) : (
                data.recentEvents.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between rounded-lg border border-[#25345A] bg-[#0D1527] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono text-[#E8EEF9]">{e.reason}</span>
                      <div className="text-[11px] text-[#6E80A3]">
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
