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
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#141619]">
            Audit Log &amp; Merkle Proofs
          </h1>
          <p className="mt-1 text-sm text-[#525866]">
            Hash-chained edge logs with per-device pseudonyms and verifiable inclusion proofs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={chainMode === "onchain" ? "teal" : "amber"}>
            <Link2 className="h-3.5 w-3.5" />
            {chainMode === "onchain" ? "Polygon Amoy" : "Simulated chain"}
          </Badge>
          <a href="/api/owner/export/events.csv" className="tt-btn-secondary py-2 text-sm">
            <Download className="h-4 w-4" /> Export CSV
          </a>
        </div>
      </div>

      {msg ? (
        <div className="mb-5 rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] px-4 py-3 text-sm font-medium text-[#0F5132]">
          {msg}
        </div>
      ) : null}

      <div className="mb-7 grid gap-6 lg:grid-cols-2">
        <div className="tt-card p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#141619]">
            <Anchor className="h-5 w-5 text-[#0F5132]" /> Anchor New Batches
          </h2>
          <p className="mt-1 text-sm text-[#525866]">
            Bundle unanchored device events into a SHA-256 Merkle root and publish to the ledger.
          </p>
          <div className="mt-4 space-y-2.5">
            {Object.entries(unanchored).length === 0 ? (
              <div className="text-sm font-medium text-[#0F5132]">All events are anchored!</div>
            ) : (
              Object.entries(unanchored).map(([devId, count]) => (
                <div
                  key={devId}
                  className="flex items-center justify-between rounded-xl border border-[#ECEAE3] bg-[#F9F8F5] px-4 py-3 text-sm"
                >
                  <span>
                    <code className="font-semibold text-[#141619]">{devId}</code> ·{" "}
                    <span className="text-[#8A4B08]">{count} unanchored</span>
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

        <div className="tt-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#141619]">
              <ShieldAlert className="h-5 w-5 text-[#0F5132]" /> Inclusion Proof Verifier
            </h2>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#EBD194] bg-[#FFF8E6] px-3 py-1.5 text-xs font-semibold text-[#8A4B08]">
              <input
                type="checkbox"
                checked={tamperEnabled}
                onChange={(e) => setTamperEnabled(e.target.checked)}
                className="accent-[#8A4B08]"
              />
              Simulate tampering
            </label>
          </div>

          {!selectedEvent || !selectedProof ? (
            <p className="mt-4 text-sm text-[#525866]">
              Click any anchored event row below to verify its Merkle inclusion proof in the browser.
            </p>
          ) : (
            <div className="mt-4 space-y-3 text-sm">
              <div
                data-testid="audit-proof-status"
                className={`flex items-center gap-2.5 rounded-xl border p-3.5 font-semibold ${
                  verified
                    ? "border-[#B8D9C8] bg-[#E8F3EE] text-[#0F5132]"
                    : "border-[#F3C4C4] bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                {verified ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    VERIFIED ✔ — Event hash matches anchored Merkle root.
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5 shrink-0" />
                    TAMPER DETECTED ✘ — Modified hash does not match anchored root!
                  </>
                )}
              </div>
              <div className="rounded-xl bg-[#141619] p-4 font-mono text-xs text-[#D1D5DB] space-y-1">
                <div>Event: {selectedEvent.id}</div>
                <div className={tamperEnabled ? "text-[#FCA5A5]" : "text-[#86EFAC]"}>
                  Leaf: {shortHash(leafHashHex, 14)} {tamperEnabled ? "(ALTERED)" : ""}
                </div>
                <div>Root: {shortHash(selectedProof.root, 14)}</div>
                <div>Proof steps: {selectedProof.proof.length} (client-side SHA-256)</div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mb-7 tt-card p-6">
        <h2 className="text-lg font-bold text-[#141619]">Anchored Batches ({batches.length})</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#DFDDD4] text-xs uppercase tracking-wider text-[#6C7382]">
              <tr>
                <th className="py-2.5 pr-4">Batch</th>
                <th className="py-2.5 pr-4">Device</th>
                <th className="py-2.5 pr-4">Count</th>
                <th className="py-2.5 pr-4">Merkle Root</th>
                <th className="py-2.5 pr-4">Ledger Tx</th>
                <th className="py-2.5">Anchored</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE3]">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="py-3 pr-4 font-mono text-xs font-medium text-[#141619]">{b.id}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#525866]">{b.deviceId}</td>
                  <td className="py-3 pr-4 text-[#141619]">{b.count}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#0F5132]">{shortHash(b.root, 10)}</td>
                  <td className="py-3 pr-4">
                    {b.chainMode === "onchain" && b.txId.startsWith("0x") ? (
                      <a
                        href={`https://amoy.polygonscan.com/tx/${b.txId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-xs text-[#0F5132] underline"
                      >
                        {shortHash(b.txId, 8)}
                      </a>
                    ) : (
                      <Badge tone="amber">{shortHash(b.txId, 8)}</Badge>
                    )}
                  </td>
                  <td className="py-3 text-xs text-[#525866]">{formatTimestamp(b.ts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="tt-card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#141619]">Events ({events.length})</h2>
          <div className="flex flex-wrap gap-2">
            <select
              className="tt-input w-44 py-2 text-sm"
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
              className="tt-input w-36 py-2 text-sm"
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
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#DFDDD4] text-xs uppercase tracking-wider text-[#6C7382]">
              <tr>
                <th className="py-2.5 pr-4">Time</th>
                <th className="py-2.5 pr-4">Device</th>
                <th className="py-2.5 pr-4">Result</th>
                <th className="py-2.5 pr-4">Reason</th>
                <th className="py-2.5 pr-4">Pseudonym</th>
                <th className="py-2.5 pr-4">Hash</th>
                <th className="py-2.5">Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE3]">
              {events.map((e) => (
                <tr
                  key={e.id}
                  onClick={() => e.batchId && setSelectedEvent(e)}
                  className={`${
                    e.batchId ? "cursor-pointer hover:bg-[#F9F8F5]" : "opacity-80"
                  } ${selectedEvent?.id === e.id ? "bg-[#E8F3EE]/50" : ""}`}
                >
                  <td className="py-2.5 pr-4 text-xs text-[#525866] whitespace-nowrap">
                    {formatTimestamp(e.ts)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[#141619]">{e.deviceId}</td>
                  <td className="py-2.5 pr-4">
                    <Badge tone={e.result === "GRANTED" ? "teal" : e.result === "DENIED" ? "red" : "muted"}>
                      {e.result}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs font-medium text-[#141619]">
                    {e.reason}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[#525866]">
                    {e.pseudonym.slice(0, 10)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[#6C7382]">
                    {shortHash(e.hash, 6)}
                  </td>
                  <td className="py-2.5">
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
