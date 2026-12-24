"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Wifi,
  WifiOff,
  RefreshCw,
  Radio,
  Zap,
  Lock,
  Unlock,
  CreditCard,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  InMemoryNonceStore,
  REASON_MESSAGES,
  createChallenge,
  createEvent,
  derivePseudonym,
  parseEnvelope,
  signEventBatch,
  verifyPass,
  type ChallengePayload,
  type PassPayload,
  type VerifyReason,
} from "@taptrust/core";
import { TopNav } from "@/components/TopNav";
import { QrImage } from "@/components/QrImage";
import { Badge, formatRupees } from "@/components/UiBits";
import {
  buildFreshReaderState,
  createNewReaderKeypair,
  getReaderState,
  saveReaderState,
  signedDeviceFetch,
  type ReaderStateRecord,
} from "@/lib/reader-db";

const SEED_PAIRING_HINTS: Record<string, string> = {
  dev_hostel_gate: "GATEA001",
  dev_locker_07: "LOCKR007",
  dev_ev_02: "EVCHG002",
  dev_lab_kit: "LABKT001",
};

function playRelayClick(granted: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = granted ? "triangle" : "sawtooth";
    osc.frequency.setValueAtTime(granted ? 880 : 220, ctx.currentTime);
    if (granted) osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // ignore audio block
  }
}

interface ActiveSessionUI {
  sessionId: string;
  pseudonym: string;
  startTs: number;
  unit: "minute" | "kwh";
  units: number;
  status: "active" | "awaiting_payment" | "closed";
  amountPaise?: number;
  intentId?: string;
  upiLink?: string;
  receiptEnvelope?: string;
  receiptHash?: string;
}

export default function SimulatedReaderPage() {
  const params = useParams<{ id: string }>();
  const deviceId = params.id;

  const [reader, setReader] = useState<ReaderStateRecord | null>(null);
  const [pairingCode, setPairingCode] = useState(SEED_PAIRING_HINTS[deviceId] || "");
  const [pairingBusy, setPairingBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [relayCode, setRelayCode] = useState<string>("");
  const [challengePayload, setChallengePayload] = useState<ChallengePayload | null>(null);
  const [challengeEnvelope, setChallengeEnvelope] = useState<string>("");
  const [doorOpen, setDoorOpen] = useState(false);
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    reason: VerifyReason;
    message: string;
    disclosed: Record<string, unknown>;
    ts: number;
  } | null>(null);
  const [offlinePassInput, setOfflinePassInput] = useState("");
  const [session, setSession] = useState<ActiveSessionUI | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");
  const [nowTick, setNowTick] = useState(() => Math.floor(Date.now() / 1000));

  const nonceStoreRef = useRef(new InMemoryNonceStore());
  const readerRef = useRef<ReaderStateRecord | null>(null);
  readerRef.current = reader;
  const offlineRef = useRef(offline);
  offlineRef.current = offline;

  // Clock tick for countdown + metered session
  useEffect(() => {
    const id = setInterval(() => {
      setNowTick(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Load existing reader pairing from IndexedDB
  useEffect(() => {
    (async () => {
      const saved = await getReaderState(deviceId);
      if (saved) {
        for (const n of saved.usedNonces) nonceStoreRef.current.add(n);
        setReader(saved);
      }
    })();
  }, [deviceId]);

  const flushEventQueue = useCallback(async (current: ReaderStateRecord): Promise<ReaderStateRecord> => {
    if (current.queuedEvents.length === 0 || offlineRef.current) return current;
    const batch = signEventBatch(
      current.deviceId,
      current.queuedEvents,
      current.devicePrivateKeyB64u,
    );
    const res = await signedDeviceFetch(current, "POST", "/api/device/events", {
      batch: batch.envelope,
    });
    if (res.ok) {
      const updated = { ...current, queuedEvents: [] };
      await saveReaderState(updated);
      setReader(updated);
      return updated;
    }
    return current;
  }, []);

  const refreshPolicy = useCallback(async (current: ReaderStateRecord): Promise<ReaderStateRecord> => {
    if (offlineRef.current) return current;
    const headers: Record<string, string> = {};
    if (current.policyEtag) headers["If-None-Match"] = current.policyEtag;
    const res = await signedDeviceFetch(current, "GET", "/api/device/policy", undefined, headers);
    if (res.status === 304) {
      const updated = { ...current, lastPolicySyncTs: Math.floor(Date.now() / 1000) };
      await saveReaderState(updated);
      setReader(updated);
      return updated;
    }
    if (res.ok) {
      const data = await res.json();
      const updated: ReaderStateRecord = {
        ...current,
        policyEnvelope: data.policyBundle,
        policyPayload: data.policyPayload,
        policyEtag: data.etag || current.policyEtag,
        lastPolicySyncTs: Math.floor(Date.now() / 1000),
      };
      await saveReaderState(updated);
      setReader(updated);
      setStatusNotice(`Policy refreshed (v${data.policyPayload.version}, rev v${data.policyPayload.revocation.version}).`);
      return updated;
    }
    return current;
  }, []);

  const openNewChallenge = useCallback(
    async (current: ReaderStateRecord) => {
      if (!current.policyPayload) return;
      const ch = createChallenge({
        deviceId: current.deviceId,
        devicePrivateKey: current.devicePrivateKeyB64u,
        policyVersion: current.policyPayload.version,
        required: current.policyPayload.rules.required,
        needGrant: current.policyPayload.rules.needGrant,
        tariff: current.policyPayload.tariff,
      });
      setChallengePayload(ch.payload);
      setChallengeEnvelope(ch.envelope);

      if (!offlineRef.current) {
        try {
          const res = await fetch("/api/relay", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ deviceId: current.deviceId, challenge: ch.envelope }),
          });
          if (res.ok) {
            const data = await res.json();
            setRelayCode(data.code);
          }
        } catch {
          // stay resilient if offline
        }
      } else {
        setRelayCode("OFFLINE");
      }
    },
    [],
  );

  // Open initial challenge once reader is loaded/paired
  useEffect(() => {
    if (reader && !challengePayload) {
      openNewChallenge(reader);
    }
  }, [reader, challengePayload, openNewChallenge]);

  const handleVerifyIncomingPass = useCallback(
    async (passEnvelope: string) => {
      const current = readerRef.current;
      if (!current || !current.policyPayload || !challengePayload) return;

      const now = Math.floor(Date.now() / 1000);
      const res = verifyPass({
        passEnvelope,
        challengeState: {
          nonce: challengePayload.nonce,
          deviceId: current.deviceId,
          used: current.usedNonces.includes(challengePayload.nonce),
        },
        policyBundle: current.policyPayload,
        nowSec: now,
        nonceStore: nonceStoreRef.current,
      });

      let pseudonym = "unknown";
      try {
        const parsedPass = parseEnvelope<PassPayload>(passEnvelope, "ttp1");
        pseudonym = derivePseudonym(parsedPass.payload.holder, current.deviceId);
      } catch {
        // leave unknown
      }

      playRelayClick(res.ok);
      setLastResult({
        ok: res.ok,
        reason: res.reason,
        message: REASON_MESSAGES[res.reason],
        disclosed: res.disclosed,
        ts: now,
      });

      if (res.ok) {
        setDoorOpen(true);
        const pulseMs = current.policyPayload.rules.relayPulseMs || 3000;
        setTimeout(() => setDoorOpen(false), pulseMs);
      }

      // Queue hash-chained event
      let sessionId: string | null = null;
      const isMetered = Boolean(current.policyPayload.tariff);
      if (res.ok && isMetered && current.policyPayload.tariff) {
        sessionId = `sess_${Math.random().toString(36).slice(2, 10)}`;
        const unit = current.policyPayload.tariff.unit;
        setSession({
          sessionId,
          pseudonym,
          startTs: now,
          unit,
          units: unit === "minute" ? 1 : 0,
          status: "active",
        });
        if (!offlineRef.current) {
          signedDeviceFetch(current, "POST", "/api/device/session/start", {
            sessionId,
            pseudonym,
            unit,
          }).catch(() => {});
        }
      }

      const evt = createEvent({
        id: `evt_${current.deviceId.replace(/^dev_/, "")}_${Date.now().toString(36)}`,
        deviceId: current.deviceId,
        ts: now,
        type: isMetered && res.ok ? "SESSION_START" : "ACCESS",
        result: res.ok ? "GRANTED" : "DENIED",
        reason: res.reason,
        pseudonym,
        sessionId,
        prevHash: current.lastEventHash,
      });

      const updated: ReaderStateRecord = {
        ...current,
        lastEventHash: evt.hash,
        usedNonces: res.ok
          ? [...current.usedNonces.slice(-100), challengePayload.nonce]
          : current.usedNonces,
        queuedEvents: [...current.queuedEvents, evt],
      };
      await saveReaderState(updated);
      setReader(updated);

      if (!offlineRef.current) {
        await flushEventQueue(updated);
      }
      // Rotate challenge for next tap
      await openNewChallenge(updated);
    },
    [challengePayload, flushEventQueue, openNewChallenge],
  );

  // Poll relay for incoming pass
  useEffect(() => {
    if (!relayCode || relayCode === "OFFLINE" || offline) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/relay/${encodeURIComponent(relayCode)}/pass`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.ready && data.pass) {
          await handleVerifyIncomingPass(data.pass);
        }
      } catch {
        // ignore transient poll errors
      }
    }, 1200);
    return () => clearInterval(id);
  }, [relayCode, offline, handleVerifyIncomingPass]);

  // Poll owner remote commands every 3s
  useEffect(() => {
    if (!reader || offline) return;
    const id = setInterval(async () => {
      try {
        const res = await signedDeviceFetch(reader, "GET", "/api/device/commands");
        if (!res.ok) return;
        const data = await res.json();
        const cmds = (data.commands || []) as { id: string; type: string }[];
        for (const cmd of cmds) {
          if (cmd.type === "REFRESH_POLICY") {
            await refreshPolicy(reader);
          } else if (cmd.type === "UNLOCK") {
            setDoorOpen(true);
            playRelayClick(true);
            setStatusNotice("Remote UNLOCK command executed.");
            setTimeout(() => setDoorOpen(false), 3000);
          } else if (cmd.type === "LOCK") {
            setDoorOpen(false);
            setStatusNotice("Remote LOCK command executed.");
          } else if (cmd.type === "END_SESSION") {
            setStatusNotice("Remote END_SESSION command received.");
          }
          await signedDeviceFetch(reader, "POST", `/api/device/commands/${cmd.id}/ack`, {});
        }
      } catch {
        // ignore offline errors
      }
    }, 3000);
    return () => clearInterval(id);
  }, [reader, offline, refreshPolicy]);

  // Metered usage ticking (random walk 6.6–7.4 kW for EV charger)
  useEffect(() => {
    if (!session || session.status !== "active") return;
    const id = setInterval(() => {
      setSession((prev) => {
        if (!prev || prev.status !== "active") return prev;
        if (prev.unit === "minute") {
          const elapsed = Math.floor(Date.now() / 1000) - prev.startTs;
          return { ...prev, units: Math.max(1, Math.ceil(elapsed / 60)) };
        }
        const kw = 6.6 + Math.random() * 0.8;
        const deltaKwh = kw / 3600 * 10; // accelerated for live demo visibility
        return { ...prev, units: Math.round((prev.units + deltaKwh) * 1000) / 1000 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [session?.status, session?.sessionId]);

  async function handlePair(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setPairingBusy(true);
    try {
      const kp = await createNewReaderKeypair();
      const res = await fetch("/api/device/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: pairingCode.trim().toUpperCase(),
          devicePub: kp.publicKeyB64u,
          fw: "sim-1.0.0",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Pairing failed.");
        return;
      }
      const state = await buildFreshReaderState({
        deviceId: data.deviceId,
        deviceName: data.name,
        deviceType: data.type,
        devicePrivateKeyB64u: kp.privateKeyB64u,
        devicePublicKeyB64u: kp.publicKeyB64u,
        policyEnvelope: data.policyBundle,
        policyPayload: data.policyPayload,
      });
      setReader(state);
      await openNewChallenge(state);
    } finally {
      setPairingBusy(false);
    }
  }

  async function toggleOffline() {
    const next = !offline;
    setOffline(next);
    offlineRef.current = next;
    if (!next && reader) {
      setStatusNotice("Network restored! Syncing queued events and refreshing policy…");
      const afterFlush = await flushEventQueue(reader);
      const afterSync = await refreshPolicy(afterFlush);
      await openNewChallenge(afterSync);
    } else {
      setStatusNotice("Network loss simulated. Verification continues from cached policy bundle.");
    }
  }

  async function handleEndSession() {
    if (!session || !reader) return;
    setPayBusy(true);
    try {
      const res = await signedDeviceFetch(reader, "POST", "/api/device/session/end", {
        sessionId: session.sessionId,
        units: session.units,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Could not end session.");
        return;
      }
      const intentRes = await fetch("/api/payments/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.sessionId }),
      });
      const intentData = await intentRes.json();
      setSession({
        ...session,
        status: "awaiting_payment",
        units: data.units,
        amountPaise: data.amountPaise,
        intentId: intentData.intentId,
        upiLink: intentData.upiLink,
      });
    } finally {
      setPayBusy(false);
    }
  }

  async function handleMockPay() {
    if (!session?.intentId) return;
    setPayBusy(true);
    try {
      const res = await fetch("/api/payments/mock/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intentId: session.intentId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Payment confirmation failed.");
        return;
      }
      setSession({
        ...session,
        status: "closed",
        receiptEnvelope: data.receipt,
        receiptHash: data.receiptHash,
      });
    } finally {
      setPayBusy(false);
    }
  }

  const policyFreshnessSec = reader?.policyPayload
    ? Math.max(0, reader.policyPayload.issuedAt + reader.policyPayload.offlineMaxAgeSec - nowTick)
    : 0;

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href="/sim" className="inline-flex items-center gap-1.5 text-xs text-[#93A3BF] hover:text-[#E8EEF9]">
            <ArrowLeft className="h-3.5 w-3.5" /> All Readers
          </Link>
          <Badge tone="amber">
            Simulated reader (browser). Same verification code as the ESP32 firmware.
          </Badge>
        </div>

        {error ? (
          <div className="mb-4 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-200">
            {error}
          </div>
        ) : null}

        {!reader ? (
          <form onSubmit={handlePair} className="mx-auto max-w-md tt-card p-6">
            <div className="flex items-center gap-2 text-[#2DD4BF]">
              <Radio className="h-5 w-5" />
              <h1 className="text-lg font-bold text-[#E8EEF9]">Pair Simulated Reader</h1>
            </div>
            <p className="mt-2 text-xs text-[#93A3BF]">
              Generates a device Ed25519 keypair in IndexedDB and registers it with{" "}
              <code>{deviceId}</code> using a one-time pairing code.
            </p>
            <label htmlFor="pair-code" className="mt-4 block text-xs font-medium text-[#93A3BF]">
              Pairing Code
            </label>
            <input
              id="pair-code"
              type="text"
              className="tt-input mt-1 font-mono uppercase tracking-widest"
              value={pairingCode}
              onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
              placeholder="GATEA001"
              required
            />
            {SEED_PAIRING_HINTS[deviceId] ? (
              <p className="mt-1.5 text-[11px] text-[#6E80A3]">
                Seeded demo code: <code>{SEED_PAIRING_HINTS[deviceId]}</code>
              </p>
            ) : null}
            <button type="submit" disabled={pairingBusy} className="tt-btn-primary mt-4 w-full">
              {pairingBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Pair Reader &amp; Sync Policy
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            {/* Header bar */}
            <div className="tt-card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold text-[#E8EEF9]">{reader.deviceName}</h1>
                  <Badge tone={doorOpen ? "teal" : "muted"}>
                    {doorOpen ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {doorOpen ? "UNLOCKED" : "LOCKED"}
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-[#93A3BF]">
                  <span>
                    Policy <code>v{reader.policyPayload?.version ?? "?"}</code>
                  </span>
                  <span>
                    Revocation <code>v{reader.policyPayload?.revocation.version ?? "?"}</code>
                  </span>
                  <span>
                    Offline budget <code>{Math.floor(policyFreshnessSec / 3600)}h {Math.floor((policyFreshnessSec % 3600) / 60)}m</code>
                  </span>
                  <span>
                    Queued events <code>{reader.queuedEvents.length}</code>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => refreshPolicy(reader)}
                  disabled={offline}
                  className="tt-btn-secondary py-2 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh Policy
                </button>
                <button
                  type="button"
                  onClick={toggleOffline}
                  className={offline ? "tt-btn-primary py-2 text-xs" : "tt-btn-danger py-2 text-xs"}
                >
                  {offline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                  {offline ? "Restore Network" : "Simulate Network Loss"}
                </button>
              </div>
            </div>

            {statusNotice ? (
              <div className="rounded-xl border border-[#25345A] bg-[#16223B] px-4 py-2 text-xs text-[#E8EEF9]">
                {statusNotice}
              </div>
            ) : null}

            {/* Result Banner */}
            {lastResult ? (
              <div
                data-testid="reader-result"
                className={`rounded-2xl border-2 p-6 text-center transition ${
                  lastResult.ok
                    ? "border-[#2DD4BF] bg-[#2DD4BF]/12 text-[#2DD4BF]"
                    : "border-red-400 bg-red-500/12 text-red-300"
                }`}
              >
                {lastResult.ok ? (
                  <CheckCircle2 className="mx-auto h-14 w-14" />
                ) : (
                  <XCircle className="mx-auto h-14 w-14" />
                )}
                <div className="mt-2 text-3xl font-bold tracking-wide">
                  {lastResult.ok ? "GRANTED" : "DENIED"}
                </div>
                <div className="mt-1 font-mono text-sm font-semibold">{lastResult.reason}</div>
                <p className="mt-1 text-sm text-[#E8EEF9]">{lastResult.message}</p>
                {Object.keys(lastResult.disclosed).length > 0 ? (
                  <div className="mt-3 flex justify-center gap-2 text-xs">
                    {Object.entries(lastResult.disclosed).map(([k, v]) => (
                      <Badge key={k} tone="teal">
                        {k}: {String(v)}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Metered Session Panel */}
            {session ? (
              <div className="tt-card border-[#FBBF24]/40 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-[#E8EEF9]">
                    <Zap className="h-4 w-4 text-[#FBBF24]" /> Metered Session:{" "}
                    <code>{session.sessionId}</code>
                  </h2>
                  <Badge tone={session.status === "closed" ? "teal" : "amber"}>
                    {session.status}
                  </Badge>
                </div>

                {session.status === "active" ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#93A3BF]">Live Usage</div>
                      <div className="text-2xl font-bold text-[#FBBF24]">
                        {session.units} {session.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={payBusy}
                      onClick={handleEndSession}
                      className="tt-btn-primary"
                    >
                      {payBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      End Session &amp; Bill
                    </button>
                  </div>
                ) : null}

                {session.status === "awaiting_payment" ? (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <Badge tone="amber">MOCK PAYMENT (no money moves)</Badge>
                      <div className="mt-2 text-2xl font-bold text-[#E8EEF9]">
                        {formatRupees(session.amountPaise)}
                      </div>
                      <p className="mt-1 text-xs text-[#93A3BF]">
                        UPI demo VPA: <code>taptrust@mock</code> · {session.units} {session.unit}
                      </p>
                      <button
                        type="button"
                        disabled={payBusy}
                        onClick={handleMockPay}
                        className="tt-btn-primary mt-4 w-full"
                      >
                        <CreditCard className="h-4 w-4" />
                        Simulate Successful Payment
                      </button>
                    </div>
                    <div className="flex justify-center">
                      {session.upiLink ? (
                        <QrImage value={session.upiLink} size={140} label="Mock UPI QR" />
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {session.status === "closed" && session.receiptEnvelope ? (
                  <div className="mt-4 rounded-xl border border-[#2DD4BF]/40 bg-[#2DD4BF]/8 p-4 text-xs">
                    <div className="font-semibold text-[#2DD4BF]">
                      Signed Receipt Issued (ttr1) &amp; Hash Logged
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[#E8EEF9] break-all">
                      Receipt Hash: {session.receiptHash}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSession(null)}
                      className="tt-btn-secondary mt-3 py-1.5 text-xs"
                    >
                      Dismiss
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Active Challenge / QR */}
            <div className="grid gap-5 md:grid-cols-2">
              <div className="tt-card flex flex-col items-center p-6 text-center">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#93A3BF]">
                  Relay Code (BLE Stand-in)
                </div>
                <div
                  data-testid="relay-code-display"
                  className="mt-2 font-mono text-4xl font-bold tracking-[0.2em] text-[#2DD4BF]"
                >
                  {relayCode || "……"}
                </div>
                {relayCode && relayCode !== "OFFLINE" ? (
                  <div className="mt-4">
                    <QrImage
                      value={`${typeof window !== "undefined" ? window.location.origin : ""}/wallet/present?code=${relayCode}`}
                      size={180}
                      label="Scan to present pass"
                    />
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => openNewChallenge(reader)}
                  className="tt-btn-secondary mt-4 py-1.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> New Challenge
                </button>
              </div>

              <div className="tt-card p-6">
                <h2 className="text-sm font-semibold text-[#E8EEF9]">Active Policy Rules</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {reader.policyPayload?.rules.required.map((r) => (
                    <Badge key={r.claim} tone="teal">
                      {r.claim}={String(r.eq)}
                    </Badge>
                  ))}
                  {reader.policyPayload?.rules.needGrant ? (
                    <Badge tone="violet">
                      grant: {reader.policyPayload.rules.needGrant.group}
                    </Badge>
                  ) : null}
                  {reader.policyPayload?.rules.timeWindow ? (
                    <Badge tone="muted">
                      {reader.policyPayload.rules.timeWindow.from}–
                      {reader.policyPayload.rules.timeWindow.to} (
                      {reader.policyPayload.rules.timeWindow.tz})
                    </Badge>
                  ) : null}
                </div>

                <div className="mt-5 border-t border-[#25345A] pt-4">
                  <label
                    htmlFor="offline-pass"
                    className="block text-xs font-medium text-[#93A3BF]"
                  >
                    Direct Pass Paste (works completely offline)
                  </label>
                  <textarea
                    id="offline-pass"
                    rows={3}
                    className="tt-input mt-1.5 font-mono text-[11px]"
                    placeholder="ttp1...."
                    value={offlinePassInput}
                    onChange={(e) => setOfflinePassInput(e.target.value)}
                  />
                  <button
                    type="button"
                    disabled={!offlinePassInput.trim()}
                    onClick={async () => {
                      await handleVerifyIncomingPass(offlinePassInput.trim());
                      setOfflinePassInput("");
                    }}
                    className="tt-btn-primary mt-2 w-full py-2 text-xs"
                  >
                    Verify Pass Locally
                  </button>
                </div>

                {challengeEnvelope ? (
                  <div className="mt-3 text-[11px] text-[#6E80A3]">
                    Challenge signed by device key (<code>{reader.devicePublicKeyB64u.slice(0, 10)}…</code>)
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
