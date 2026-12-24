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

  useEffect(() => {
    const id = setInterval(() => {
      setNowTick(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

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

  const openNewChallenge = useCallback(async (current: ReaderStateRecord) => {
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
        // stay resilient offline
      }
    } else {
      setRelayCode("OFFLINE");
    }
  }, []);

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
      await openNewChallenge(updated);
    },
    [challengePayload, flushEventQueue, openNewChallenge],
  );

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
        const deltaKwh = (kw / 3600) * 10;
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
      <main className="tt-container flex-1 py-8 lg:py-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link href="/sim" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525866] hover:text-[#141619]">
            <ArrowLeft className="h-4 w-4" /> All Readers
          </Link>
          <Badge tone="amber">
            Simulated reader (browser). Same verification code as the ESP32 firmware.
          </Badge>
        </div>

        {error ? (
          <div className="mb-5 rounded-xl border border-[#F3C4C4] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
            {error}
          </div>
        ) : null}

        {!reader ? (
          <div className="mx-auto max-w-lg tt-card-elevated p-8">
            <form onSubmit={handlePair}>
              <div className="flex items-center gap-2.5 text-[#0F5132]">
                <Radio className="h-5 w-5" />
                <h1 className="text-2xl font-bold text-[#141619]">Pair Simulated Reader</h1>
              </div>
              <p className="mt-2 text-sm text-[#4A5160]">
                Generates a device Ed25519 keypair in IndexedDB and registers it with{" "}
                <code className="font-semibold text-[#141619]">{deviceId}</code> using a one-time
                pairing code.
              </p>
              <label htmlFor="pair-code" className="mt-5 block text-sm font-medium text-[#374151]">
                Pairing Code
              </label>
              <input
                id="pair-code"
                type="text"
                className="tt-input mt-2 font-mono text-lg uppercase tracking-widest"
                value={pairingCode}
                onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
                placeholder="GATEA001"
                required
              />
              {SEED_PAIRING_HINTS[deviceId] ? (
                <p className="mt-2 text-xs text-[#6C7382]">
                  Seeded demo code: <code className="font-semibold text-[#0F5132]">{SEED_PAIRING_HINTS[deviceId]}</code>
                </p>
              ) : null}
              <button type="submit" disabled={pairingBusy} className="tt-btn-primary mt-5 w-full py-3 text-base">
                {pairingBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Pair Reader &amp; Sync Policy
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Status Bar */}
            <div className="tt-card flex flex-wrap items-center justify-between gap-4 p-6">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl">
                    {reader.deviceName}
                  </h1>
                  <Badge tone={doorOpen ? "teal" : "muted"}>
                    {doorOpen ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {doorOpen ? "UNLOCKED" : "LOCKED"}
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-[#525866]">
                  <span>
                    Policy <code className="font-semibold text-[#141619]">v{reader.policyPayload?.version ?? "?"}</code>
                  </span>
                  <span>
                    Revocation <code className="font-semibold text-[#141619]">v{reader.policyPayload?.revocation.version ?? "?"}</code>
                  </span>
                  <span>
                    Offline budget <code className="font-semibold text-[#141619]">{Math.floor(policyFreshnessSec / 3600)}h {Math.floor((policyFreshnessSec % 3600) / 60)}m</code>
                  </span>
                  <span>
                    Queued events <code className="font-semibold text-[#141619]">{reader.queuedEvents.length}</code>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => refreshPolicy(reader)}
                  disabled={offline}
                  className="tt-btn-secondary py-2 text-sm"
                >
                  <RefreshCw className="h-4 w-4" /> Refresh Policy
                </button>
                <button
                  type="button"
                  onClick={toggleOffline}
                  className={offline ? "tt-btn-primary py-2 text-sm" : "tt-btn-danger py-2 text-sm"}
                >
                  {offline ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                  {offline ? "Restore Network" : "Simulate Network Loss"}
                </button>
              </div>
            </div>

            {statusNotice ? (
              <div className="rounded-xl border border-[#DFDDD4] bg-white px-4 py-3 text-sm font-medium text-[#141619]">
                {statusNotice}
              </div>
            ) : null}

            {/* Access Result Banner */}
            {lastResult ? (
              <div
                data-testid="reader-result"
                className={`rounded-2xl border-2 p-7 text-center transition ${
                  lastResult.ok
                    ? "border-[#0F5132] bg-[#E8F3EE] text-[#0F5132]"
                    : "border-[#991B1B] bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                {lastResult.ok ? (
                  <CheckCircle2 className="mx-auto h-14 w-14" />
                ) : (
                  <XCircle className="mx-auto h-14 w-14" />
                )}
                <div className="mt-2 text-4xl font-bold tracking-tight">
                  {lastResult.ok ? "GRANTED" : "DENIED"}
                </div>
                <div className="mt-1 font-mono text-sm font-semibold">{lastResult.reason}</div>
                <p className="mt-1.5 text-base text-[#141619]">{lastResult.message}</p>
                {Object.keys(lastResult.disclosed).length > 0 ? (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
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
              <div className="tt-card border-[#EBD194] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#141619]">
                    <Zap className="h-5 w-5 text-[#8A4B08]" /> Metered Session:{" "}
                    <code>{session.sessionId}</code>
                  </h2>
                  <Badge tone={session.status === "closed" ? "teal" : "amber"}>
                    {session.status}
                  </Badge>
                </div>

                {session.status === "active" ? (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs uppercase tracking-wider text-[#6C7382]">Live Usage</div>
                      <div className="text-3xl font-bold text-[#141619]">
                        {session.units} {session.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={payBusy}
                      onClick={handleEndSession}
                      className="tt-btn-primary px-6 py-3 text-base"
                    >
                      {payBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      End Session &amp; Bill
                    </button>
                  </div>
                ) : null}

                {session.status === "awaiting_payment" ? (
                  <div className="mt-5 grid items-center gap-6 sm:grid-cols-2">
                    <div>
                      <Badge tone="amber">MOCK PAYMENT (no money moves)</Badge>
                      <div className="mt-3 text-3xl font-bold text-[#141619]">
                        {formatRupees(session.amountPaise)}
                      </div>
                      <p className="mt-1 text-sm text-[#4A5160]">
                        UPI demo VPA: <code>taptrust@mock</code> · {session.units} {session.unit}
                      </p>
                      <button
                        type="button"
                        disabled={payBusy}
                        onClick={handleMockPay}
                        className="tt-btn-primary mt-5 w-full py-3"
                      >
                        <CreditCard className="h-4 w-4" />
                        Simulate Successful Payment
                      </button>
                    </div>
                    <div className="flex justify-center">
                      {session.upiLink ? (
                        <QrImage value={session.upiLink} size={160} label="Mock UPI QR" />
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {session.status === "closed" && session.receiptEnvelope ? (
                  <div className="mt-5 rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] p-4 text-sm">
                    <div className="font-bold text-[#0F5132]">
                      Signed Receipt Issued (ttr1) &amp; Hash Logged
                    </div>
                    <div className="mt-1 font-mono text-xs text-[#141619] break-all">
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

            {/* Main 2-column Hardware Terminal + Policy Panel */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="tt-card-dark flex flex-col items-center p-8 text-center lg:col-span-6">
                <div className="text-xs font-semibold uppercase tracking-widest text-[#9DA3AF]">
                  Relay Code (BLE Stand-in)
                </div>
                <div
                  data-testid="relay-code-display"
                  className="mt-3 font-mono text-5xl font-bold tracking-[0.22em] text-white"
                >
                  {relayCode || "……"}
                </div>
                {relayCode && relayCode !== "OFFLINE" ? (
                  <div className="mt-6">
                    <QrImage
                      value={`${typeof window !== "undefined" ? window.location.origin : ""}/wallet/present?code=${relayCode}`}
                      size={200}
                      label="Scan to present pass"
                    />
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => openNewChallenge(reader)}
                  className="mt-6 inline-flex items-center gap-2 rounded-lg border border-[#3E4451] bg-[#1E2228] px-4 py-2 text-sm font-medium text-white hover:border-[#6B7280] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" /> New Challenge
                </button>
              </div>

              <div className="tt-card p-6 sm:p-8 lg:col-span-6">
                <h2 className="text-lg font-bold text-[#141619]">Active Policy Rules</h2>
                <div className="mt-4 flex flex-wrap gap-2">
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

                <div className="mt-6 border-t border-[#ECEAE3] pt-5">
                  <label
                    htmlFor="offline-pass"
                    className="block text-sm font-semibold text-[#141619]"
                  >
                    Direct Pass Paste (works completely offline)
                  </label>
                  <textarea
                    id="offline-pass"
                    rows={4}
                    className="tt-input mt-2 font-mono text-xs"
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
                    className="tt-btn-primary mt-3 w-full py-2.5 text-sm"
                  >
                    Verify Pass Locally
                  </button>
                </div>

                {challengeEnvelope ? (
                  <div className="mt-4 text-xs text-[#6C7382]">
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
