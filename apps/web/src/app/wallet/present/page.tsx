"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bluetooth,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Radio,
  ShieldCheck,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import jsQR from "jsqr";
import {
  createPass,
  selectDisclosuresForClaims,
  verifyChallenge,
  type ChallengePayload,
} from "@taptrust/core";
import { TopNav } from "@/components/TopNav";
import { Badge, formatRupees } from "@/components/UiBits";
import {
  addConsentHistory,
  getGrantCredentials,
  getIdentityCredentials,
  getUnlockedPrivateKey,
  getWalletKeyRecord,
  unlockWalletWithPin,
  type StoredGrantCredential,
  type StoredIdentityCredential,
} from "@/lib/wallet-db";

interface LoadedChallenge {
  code: string;
  deviceId: string;
  deviceName: string;
  deviceType: string;
  devicePub: string | null;
  challenge: ChallengePayload;
  rawEnvelope: string;
}

export default function WalletPresentPage() {
  const [transport, setTransport] = useState<"relay" | "scan" | "ble">("relay");
  const [codeInput, setCodeInput] = useState("");
  const [hasBle, setHasBle] = useState(false);
  const [pin, setPin] = useState("1234");
  const [needsUnlock, setNeedsUnlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [challengeData, setChallengeData] = useState<LoadedChallenge | null>(null);
  const [creds, setCreds] = useState<StoredIdentityCredential[]>([]);
  const [grants, setGrants] = useState<StoredGrantCredential[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [scanning, setScanning] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setHasBle(typeof navigator !== "undefined" && "bluetooth" in navigator);
    (async () => {
      const rec = await getWalletKeyRecord();
      if (rec && !getUnlockedPrivateKey()) {
        setNeedsUnlock(true);
      }
      const [c, g] = await Promise.all([getIdentityCredentials(), getGrantCredentials()]);
      setCreds(c);
      setGrants(g);
    })();
    const params = new URLSearchParams(window.location.search);
    const qCode = params.get("code");
    if (qCode) {
      setCodeInput(qCode.toUpperCase());
    }
  }, []);

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let stopped = false;

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (!videoRef.current || stopped) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        const tick = () => {
          if (stopped || !videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const img = ctx.getImageData(0, 0, c.width, c.height);
              const decoded = jsQR(img.data, img.width, img.height);
              if (decoded?.data) {
                const raw = decoded.data.trim();
                const match = /code=([A-Z0-9]{4,10})/i.exec(raw);
                const foundCode = (match ? match[1]! : raw).toUpperCase();
                setCodeInput(foundCode);
                setScanning(false);
                setTransport("relay");
                fetchChallenge(foundCode);
                return;
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setError("Camera access denied or unavailable. Enter the 6-character relay code manually.");
        setScanning(false);
      }
    }
    start();

    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scanning]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await unlockWalletWithPin(pin);
    if (!res.ok) {
      setError("Incorrect PIN.");
      return;
    }
    setNeedsUnlock(false);
  }

  async function fetchChallenge(overrideCode?: string) {
    const code = (overrideCode ?? codeInput).trim().toUpperCase();
    if (!code) {
      setError("Enter the 6-character code shown on the reader.");
      return;
    }
    setError("");
    setStatusMsg("");
    setSubmitted(false);
    setBusy(true);
    try {
      const res = await fetch(`/api/relay/${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Could not load reader challenge.");
        return;
      }

      let pub = data.devicePub as string | null;
      if (!pub) {
        const pubRes = await fetch(`/api/devices/${encodeURIComponent(data.deviceId)}/public`);
        if (pubRes.ok) {
          const pubJson = await pubRes.json();
          pub = pubJson.pubkey;
        }
      }
      if (!pub) {
        setError("Reader public key is missing. Pair the reader first.");
        return;
      }

      const verified = verifyChallenge(data.challenge, pub);
      if (!verified.ok || !verified.payload) {
        setError(`Fake or expired reader blocked: ${verified.error}`);
        return;
      }

      setChallengeData({
        code,
        deviceId: data.deviceId,
        deviceName: data.deviceName,
        deviceType: data.deviceType,
        devicePub: pub,
        challenge: verified.payload,
        rawEnvelope: data.challenge,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    if (!challengeData) return;
    setError("");
    setBusy(true);
    try {
      const keyRec = await getWalletKeyRecord();
      const priv = getUnlockedPrivateKey();
      if (!keyRec || !priv) {
        setNeedsUnlock(true);
        setError("Unlock your wallet first.");
        return;
      }

      const primaryCred = creds[0];
      const credEnvelopes: string[] = [];
      let selectedDisclosures: string[] = [];

      if (primaryCred) {
        credEnvelopes.push(primaryCred.envelope);
        selectedDisclosures = selectDisclosuresForClaims(
          primaryCred.disclosures,
          challengeData.challenge.required,
        );
      }

      const matchingGrantGroups: string[] = [];
      if (challengeData.challenge.needGrant) {
        const neededGroup = challengeData.challenge.needGrant.group;
        const matchingGrants = grants.filter((g) => g.payload.group === neededGroup);
        for (const g of matchingGrants) {
          credEnvelopes.push(g.envelope);
          matchingGrantGroups.push(g.payload.group);
        }
      }

      const pass = createPass({
        holderPrivateKey: priv,
        holderPublicKey: keyRec.publicKeyB64u,
        aud: challengeData.deviceId,
        nonce: challengeData.challenge.nonce,
        creds: credEnvelopes,
        disclosures: selectedDisclosures,
      });

      const res = await fetch(`/api/relay/${encodeURIComponent(challengeData.code)}/pass`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pass: pass.envelope }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Failed to send pass to reader.");
        return;
      }

      await addConsentHistory({
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ts: Math.floor(Date.now() / 1000),
        deviceId: challengeData.deviceId,
        deviceName: challengeData.deviceName,
        sharedClaims: challengeData.challenge.required.map((r) => `${r.claim}=${String(r.eq)}`),
        grantGroups: matchingGrantGroups,
        withheldClaims: ["displayName", "Aadhaar number", "DOB", "address", "photo"],
        status: "approved",
      });

      setSubmitted(true);
      setStatusMsg("Signed pass sent! Check the reader screen for GRANTED / DENIED.");
    } finally {
      setBusy(false);
    }
  }

  function handleDeny() {
    if (challengeData) {
      addConsentHistory({
        id: `hist_${Date.now()}`,
        ts: Math.floor(Date.now() / 1000),
        deviceId: challengeData.deviceId,
        deviceName: challengeData.deviceName,
        sharedClaims: [],
        grantGroups: [],
        withheldClaims: ["All claims withheld by user"],
        status: "denied",
      }).catch(() => {});
    }
    setChallengeData(null);
    setStatusMsg("Request declined. Nothing was shared with the reader.");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="tt-container flex-1 py-8 lg:py-12">
        <Link href="/wallet" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#525866] hover:text-[#141619]">
          <ArrowLeft className="h-4 w-4" /> Back to Wallet
        </Link>

        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-[#141619]">Tap to Present</h1>
          <p className="mt-1.5 text-base text-[#4A5160]">
            Verify the reader&apos;s signature first and approve only the exact claims required.
          </p>
        </div>

        {error ? (
          <div className="mt-5 flex max-w-2xl items-start gap-2.5 rounded-xl border border-[#F3C4C4] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {statusMsg && !challengeData ? (
          <div className="mt-5 max-w-2xl rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] p-4 text-sm font-medium text-[#0F5132]">
            {statusMsg}
          </div>
        ) : null}

        {needsUnlock ? (
          <form onSubmit={handleUnlock} className="mt-8 max-w-md tt-card-elevated p-7">
            <div className="flex items-center gap-2 text-[#8A4B08]">
              <Lock className="h-5 w-5" />
              <h2 className="text-lg font-bold text-[#141619]">Unlock Wallet</h2>
            </div>
            <input
              type="password"
              inputMode="numeric"
              className="tt-input mt-4"
              placeholder="PIN (demo: 1234)"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <button type="submit" className="tt-btn-primary mt-4 w-full py-3">
              <KeyRound className="h-4 w-4" /> Unlock
            </button>
          </form>
        ) : null}

        {!needsUnlock && !challengeData ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { id: "relay", label: "Relay Code", icon: Radio },
                  { id: "scan", label: "Scan QR", icon: Camera },
                  { id: "ble", label: "Bluetooth", icon: Bluetooth },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = transport === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTransport(t.id as "relay" | "scan" | "ble");
                        setScanning(t.id === "scan");
                        setError("");
                      }}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-4 text-sm font-medium cursor-pointer transition ${
                        active
                          ? "border-[#0F5132] bg-[#E8F3EE] text-[#0F5132]"
                          : "border-[#DFDDD4] bg-white text-[#4A5160] hover:border-[#A9A69A]"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {transport === "relay" ? (
                <div className="tt-card p-6 sm:p-7">
                  <div className="mb-2 flex items-center justify-between">
                    <label htmlFor="relay-code" className="text-sm font-semibold text-[#141619]">
                      Enter Reader Relay Code
                    </label>
                    <Badge tone="amber">BLE stand-in</Badge>
                  </div>
                  <input
                    id="relay-code"
                    type="text"
                    maxLength={10}
                    className="tt-input mt-1 text-center font-mono text-2xl font-bold uppercase tracking-[0.28em]"
                    placeholder="A7K3P9"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  />
                  <button
                    type="button"
                    disabled={busy || !codeInput.trim()}
                    onClick={() => fetchChallenge()}
                    className="tt-btn-primary mt-5 w-full py-3 text-base"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                    Verify Reader &amp; Review Request
                  </button>
                </div>
              ) : null}

              {transport === "scan" ? (
                <div className="tt-card p-5 text-center">
                  <video ref={videoRef} className="mx-auto w-full max-w-md rounded-xl bg-[#141619]" playsInline muted />
                  <canvas ref={canvasRef} className="hidden" />
                  <p className="mt-3 text-sm text-[#525866]">
                    Point your camera at the QR code on the Simulated Reader screen.
                  </p>
                </div>
              ) : null}

              {transport === "ble" ? (
                <div className="tt-card p-6 text-sm text-[#4A5160]">
                  <div className="text-base font-bold text-[#141619]">ESP32 Bluetooth LE Transport</div>
                  <p className="mt-2">
                    {hasBle
                      ? "Web Bluetooth is available in this browser. Connect to an ESP32 reader advertising service UUID 7a1c0001-5b7e-4d2a-9c1e-0a7a57c0de01."
                      : "Web Bluetooth is not supported in this browser. Use Relay Code or Scan QR with the Simulated Reader."}
                  </p>
                  <div className="mt-4 rounded-xl border border-[#EBD194] bg-[#FFF8E6] p-3.5 text-xs text-[#8A4B08]">
                    For browser-to-browser demos without physical ESP32 hardware, switch to Relay Code.
                  </div>
                </div>
              ) : null}
            </div>

            <div className="tt-card-muted p-6 lg:col-span-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#525866]">
                Active Credential Ready
              </h2>
              {creds[0] ? (
                <div className="mt-3 rounded-xl bg-white p-4 border border-[#DFDDD4]">
                  <div className="font-bold text-[#141619]">{String(creds[0].claims.displayName)}</div>
                  <div className="mt-1 text-xs text-[#525866]">
                    18+: {String(creds[0].claims.ageOver18)} · 21+: {String(creds[0].claims.ageOver21)}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-[#525866]">
                  No credential loaded yet.{" "}
                  <Link href="/wallet/onboard" className="font-semibold text-[#0F5132] underline">
                    Onboard first
                  </Link>
                  .
                </p>
              )}
              <div className="mt-4 text-xs text-[#525866]">
                Grants stored: <strong className="text-[#141619]">{grants.length}</strong>{" "}
                {grants.length > 0 ? `(${grants.map((g) => g.payload.group).join(", ")})` : ""}
              </div>
            </div>
          </div>
        ) : null}

        {/* Consent Screen */}
        {challengeData && !submitted ? (
          <div className="mt-8 mx-auto max-w-2xl tt-card-elevated p-7 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone="teal">
                <ShieldCheck className="h-3.5 w-3.5" /> Reader signature verified
              </Badge>
              <code className="text-xs text-[#6C7382]">{challengeData.deviceId}</code>
            </div>

            <h2 className="mt-4 text-2xl font-bold text-[#141619]">
              {challengeData.deviceName} requests access check
            </h2>
            <p className="mt-1 text-sm text-[#4A5160]">
              Review carefully before approving. Your pass expires in 30 seconds and only works once.
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                  This device WILL learn:
                </div>
                <ul className="mt-3 space-y-2 text-sm font-medium text-[#141619]">
                  {challengeData.challenge.required.map((req) => (
                    <li key={req.claim} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F5132]" />
                      <span>
                        {req.claim === "ageOver18"
                          ? "Age 18+"
                          : req.claim === "ageOver21"
                            ? "Age 21+"
                            : req.claim}
                      </span>
                    </li>
                  ))}
                  {challengeData.challenge.needGrant ? (
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F5132]" />
                      <span>
                        Group member: <code>{challengeData.challenge.needGrant.group}</code>
                      </span>
                    </li>
                  ) : null}
                </ul>
              </div>

              <div className="rounded-xl border border-[#DFDDD4] bg-[#F4F3EF] p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#525866]">
                  This device will NOT learn:
                </div>
                <ul className="mt-3 space-y-1.5 text-sm text-[#525866]">
                  {["Your full name", "Your Aadhaar number", "Date of birth", "Home address", "Photo"].map(
                    (item) => (
                      <li key={item} className="flex items-center gap-2">
                        <XCircle className="h-4 w-4 text-[#991B1B]" />
                        <span>{item}</span>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            </div>

            {challengeData.challenge.tariff ? (
              <div className="mt-4 rounded-xl border border-[#EBD194] bg-[#FFF8E6] p-3.5 text-sm font-medium text-[#8A4B08]">
                Metered device: {formatRupees(challengeData.challenge.tariff.ratePaise)}/
                {challengeData.challenge.tariff.unit} (minimum{" "}
                {formatRupees(challengeData.challenge.tariff.minChargePaise)})
              </div>
            ) : null}

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" onClick={handleDeny} className="tt-btn-danger py-3 text-base">
                Deny
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleApprove}
                className="tt-btn-primary py-3 text-base"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Approve &amp; Send
              </button>
            </div>
          </div>
        ) : null}

        {submitted && challengeData ? (
          <div className="mt-8 mx-auto max-w-lg tt-card-elevated p-8 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-[#0F5132]" />
            <h2 className="mt-3 text-2xl font-bold text-[#141619]">Pass Submitted!</h2>
            <p className="mt-2 text-sm text-[#4A5160]">{statusMsg}</p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => {
                  setChallengeData(null);
                  setSubmitted(false);
                  setCodeInput("");
                }}
                className="tt-btn-primary"
              >
                Present Another Pass
              </button>
              <Link href="/wallet" className="tt-btn-secondary">
                Return to Wallet
              </Link>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
