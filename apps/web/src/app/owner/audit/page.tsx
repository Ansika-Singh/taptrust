"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Anchor,
  CheckCircle2,
  XCircle,
  Download,
  ShieldAlert,
  AlertTriangle,
  Link2,
} from "lucide-react";
import { hexToBytes, sha256Hex, verifyProof, type MerkleProofStep } from "@taptrust/core";
import { OwnerShell } from "@/components/OwnerShell";
import { Badge, formatTimestamp, shortHash } from "@/components/UiBits";

interface AuditEvent {
  id: string;
  deviceId: string;
  ts: number;
  type: string;
  result: string;
  reason: string;
  pseudonym: string;
  prevHash: string;
  hash: string;
  batchId: string | null;
}

interface BatchRow {
  id: string;
  deviceId: string;
  root: string;
  count: number;
  fromTs: number;
  toTs: number;
  txId: string;
  chainMode: "simulated" | "onchain";
  ts: number;
}

interface ProofInfo {
  root: string;
  index: number;
  proof: MerkleProofStep[];
}

export default function OwnerAuditPage() {
  const router = useRouter();
  const [chainMode, setChainMode] = useState<"simulated" | "onchain">("simulated");
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [proofs, setProofs] = useState<Record<string, ProofInfo>>({});
  const [unanchored, setUnanchored] = useState<Record<string, number>>({});
  const [devices, setDevices] = useState<{ id: string; name: string }[]>([]);
  const [deviceFilter, setDeviceFilter] = useState("");
  const [resultFilter, setResultFilter] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);
  const [tamperEnabled, setTamperEnabled] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (deviceFilter) qs.set("deviceId", deviceFilter);
    if (resultFilter) qs.set("result", resultFilter);
    const res = await fetch(`/api/owner/audit?${qs.toString()}`);
    if (res.status === 401) {
      router.replace("/owner");
      return;
    }
    const data = await res.json();
    setChainMode(data.chainMode || "simulated");
    setEvents(data.events || []);
    setBatches(data.batches || []);
    setProofs(data.proofs || {});
    setUnanchored(data.unanchoredByDevice || {});
    setDevices(data.devices || []);
    // Auto-select first anchored event so verifier is immediately interactive
    const firstAnchored = (data.events || []).find((e: AuditEvent) => Boolean(e.batchId));
    setSelectedEvent((prev) => prev ?? firstAnchored ?? null);
  }, [deviceFilter, resultFilter, router]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAnchor(deviceId: string) {
    const res = await fetch(`/api/owner/devices/${deviceId}/anchor`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data?.error?.message || "Anchor failed.");
      return;
    }
    setMsg(
      `Anchored ${data.batch.count} events for ${deviceId}! Root: ${shortHash(data.batch.root, 10)} · Tx: ${data.batch.txId}`,
    );
    await load();
  }

  const selectedProof = selectedEvent ? proofs[selectedEvent.id] : undefined;
  const leafHashHex = selectedEvent
    ? tamperEnabled
      ? sha256Hex(`${selectedEvent.hash}-tampered`)
      : selectedEvent.hash
    : "";
  const verified =
    selectedEvent && selectedProof
      ? verifyProof(hexToBytes(leafHashHex), selectedProof.proof, selectedProof.root)
      : null;

  return (
    <OwnerShell chainMode={chainMode}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EEF9]">Audit Log &amp; Merkle Proofs</h1>
          <p className="text-sm text-[#93A3BF]">
            Hash-chained edge logs with per-device pseudonyms and verifiable inclusion proofs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={chainMode === "onchain" ? "teal" : "amber"}>
            <Link2 className="h-3.5 w-3.5" />
            {chainMode === "onchain" ? "Polygon Amoy" : "Simulated chain"}
          </Badge>
          <a href="/api/owner/export/events.csv" className="tt-btn-secondary py-2 text-xs">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
        </div>
      </div>

      {msg ? (
        <div className="mb-4 rounded-xl border border-[#2DD4BF]/40 bg-[#2DD4BF]/10 px-4 py-2.5 text-xs text-[#2DD4BF]">
          {msg}
        </div>
      ) : null}

      {/* Unanchored Batch Controls */}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <div className="tt-card p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#E8EEF9]">
            <Anchor className="h-4 w-4 text-[#2DD4BF]" /> Anchor New Batches
          </h2>
          <p className="mt-1 text-xs text-[#93A3BF]">
            Bundle unanchored device events into a SHA-256 Merkle root and publish to the ledger.
          </p>
          <div className="mt-3 space-y-2">
            {Object.entries(unanchored).length === 0 ? (
              <div className="text-xs text-[#2DD4BF]">All events are anchored!</div>
            ) : (
              Object.entries(unanchored).map(([devId, count]) => (
                <div
                  key={devId}
                  className="flex items-center justify-between rounded-xl border border-[#25345A] bg-[#0D1527] px-3 py-2 text-xs"
                >
                  <span>
                    <code className="text-[#E8EEF9]">{devId}</code> ·{" "}
                    <span className="text-[#FBBF24]">{count} unanchored</span>
                  </span>
                  <button
                    onClick={() => handleAnchor(devId)}
                    className="tt-btn-primary py-1.5 text-xs"
                  >
                    Anchor Now
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Interactive Inclusion Proof Verifier */}
        <div className="tt-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#E8EEF9]">
              <ShieldAlert className="h-4 w-4 text-[#A78BFA]" /> Inclusion Proof Verifier
            </h2>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-2.5 py-1 text-xs text-[#FBBF24]">
              <input
                type="checkbox"
                checked={tamperEnabled}
                onChange={(e) => setTamperEnabled(e.target.checked)}
                className="accent-[#FBBF24]"
              />
              Simulate tampering
            </label>
          </div>

          {!selectedEvent || !selectedProof ? (
            <p className="mt-3 text-xs text-[#93A3BF]">
              Click any anchored event row below to verify its Merkle inclusion proof in the browser.
            </p>
          ) : (
            <div className="mt-3 space-y-2 text-xs">
              <div
                data-testid="audit-proof-status"
                className={`flex items-center gap-2 rounded-xl border p-3 font-semibold ${
                  verified
                    ? "border-[#2DD4BF]/40 bg-[#2DD4BF]/12 text-[#2DD4BF]"
                    : "border-red-400/50 bg-red-500/15 text-red-300"
                }`}
              >
                {verified ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    VERIFIED ✔ — Event hash is mathematically included in anchored Merkle root.
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5 shrink-0" />
                    TAMPER DETECTED ✘ — Modified event hash does not match anchored root!
                  </>
                )}
              </div>
              <div className="rounded-xl border border-[#25345A] bg-[#0D1527] p-3 font-mono text-[11px] text-[#93A3BF]">
                <div>Event: {selectedEvent.id}</div>
                <div className={tamperEnabled ? "text-red-300" : "text-[#E8EEF9]"}>
                  Leaf: {shortHash(leafHashHex, 14)} {tamperEnabled ? "(ALTERED)" : ""}
                </div>
                <div>Root: {shortHash(selectedProof.root, 14)}</div>
                <div>Proof steps: {selectedProof.proof.length} (client-side SHA-256)</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Anchored Batches */}
      <div className="mb-6 tt-card p-5">
        <h2 className="text-base font-semibold text-[#E8EEF9]">
          Anchored Batches ({batches.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#25345A] text-[#93A3BF]">
              <tr>
                <th className="py-2 pr-3">Batch</th>
                <th className="py-2 pr-3">Device</th>
                <th className="py-2 pr-3">Count</th>
                <th className="py-2 pr-3">Merkle Root</th>
                <th className="py-2 pr-3">Ledger Tx</th>
                <th className="py-2">Anchored</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#25345A]/60">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="py-2 pr-3 font-mono text-[#E8EEF9]">{b.id}</td>
                  <td className="py-2 pr-3 font-mono text-[#93A3BF]">{b.deviceId}</td>
                  <td className="py-2 pr-3 text-[#E8EEF9]">{b.count}</td>
                  <td className="py-2 pr-3 font-mono text-[#2DD4BF]">{shortHash(b.root, 10)}</td>
                  <td className="py-2 pr-3">
                    {b.chainMode === "onchain" && b.txId.startsWith("0x") ? (
                      <a
                        href={`https://amoy.polygonscan.com/tx/${b.txId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-[#2DD4BF] underline"
                      >
                        {shortHash(b.txId, 8)}
                      </a>
                    ) : (
                      <Badge tone="amber">{shortHash(b.txId, 8)}</Badge>
                    )}
                  </td>
                  <td className="py-2 text-[#93A3BF]">{formatTimestamp(b.ts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Event Table */}
      <div className="tt-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#E8EEF9]">Events ({events.length})</h2>
          <div className="flex gap-2">
            <select
              className="tt-input w-40 py-1.5 text-xs"
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value)}
            >
              <option value="">All devices</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              className="tt-input w-32 py-1.5 text-xs"
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
            >
              <option value="">All results</option>
              <option value="GRANTED">GRANTED</option>
              <option value="DENIED">DENIED</option>
              <option value="INFO">INFO</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#25345A] text-[#93A3BF]">
              <tr>
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Device</th>
                <th className="py-2 pr-3">Result</th>
                <th className="py-2 pr-3">Reason</th>
                <th className="py-2 pr-3">Pseudonym</th>
                <th className="py-2 pr-3">Hash</th>
                <th className="py-2">Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#25345A]/60">
              {events.map((e) => (
                <tr
                  key={e.id}
                  onClick={() => e.batchId && setSelectedEvent(e)}
                  className={`${
                    e.batchId ? "cursor-pointer hover:bg-[#16223B]" : "opacity-80"
                  } ${selectedEvent?.id === e.id ? "bg-[#16223B]" : ""}`}
                >
                  <td className="py-2 pr-3 text-[#93A3BF] whitespace-nowrap">
                    {formatTimestamp(e.ts)}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[#E8EEF9]">{e.deviceId}</td>
                  <td className="py-2 pr-3">
                    <Badge tone={e.result === "GRANTED" ? "teal" : e.result === "DENIED" ? "red" : "muted"}>
                      {e.result}
                    </Badge>
                  </td>
                  <td className="py-2 pr-3 font-mono text-[#E8EEF9]">{e.reason}</td>
                  <td className="py-2 pr-3 font-mono text-[#A78BFA]">{e.pseudonym.slice(0, 10)}</td>
                  <td className="py-2 pr-3 font-mono text-[#6E80A3]">{shortHash(e.hash, 6)}</td>
                  <td className="py-2">
                    {e.batchId ? (
                      <Badge tone="teal">Anchored</Badge>
                    ) : (
                      <Badge tone="muted">
                        <AlertTriangle className="h-3 w-3" /> Pending
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </OwnerShell>
  );
}
