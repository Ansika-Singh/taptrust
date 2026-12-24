"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  Upload,
  UserCheck,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import type { IdentityCredentialPayload } from "@taptrust/core";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/UiBits";
import {
  clearIdentityCredentials,
  createWalletWithPin,
  getUnlockedPrivateKey,
  getWalletKeyRecord,
  saveIdentityCredential,
  unlockWalletWithPin,
} from "@/lib/wallet-db";

const PERSONAS = [
  { key: "aarav", name: "Aarav Rao", age: "22", note: "Adult · Bengaluru (gets hostel-a access)" },
  { key: "meera", name: "Meera Nair", age: "17", note: "Minor · Mysuru (denied on 18+ check)" },
  { key: "kabir", name: "Kabir Shah", age: "24", note: "Adult · Pune (no group grant)" },
] as const;

export default function WalletOnboardPage() {
  const router = useRouter();
  const [hasWallet, setHasWallet] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [holderPub, setHolderPub] = useState<string | null>(null);
  const [pin, setPin] = useState("1234");
  const [xml, setXml] = useState("");
  const [selectedPersona, setSelectedPersona] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"setup" | "import" | "done">("setup");
  const [error, setError] = useState("");
  const [issuedResult, setIssuedResult] = useState<{
    assurance: "sample" | "uidai";
    claims: Record<string, string | number | boolean>;
    notice: string;
  } | null>(null);

  useEffect(() => {
    (async () => {
      const rec = await getWalletKeyRecord();
      if (rec) {
        setHasWallet(true);
        setHolderPub(rec.publicKeyB64u);
        if (getUnlockedPrivateKey()) {
          setIsUnlocked(true);
          setStep("import");
        }
      }
    })();
  }, []);

  async function handleCreateOrUnlock(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (pin.trim().length < 4) {
      setError("PIN must be at least 4 characters.");
      return;
    }
    setBusy(true);
    try {
      if (!hasWallet) {
        const rec = await createWalletWithPin(pin.trim());
        setHasWallet(true);
        setHolderPub(rec.publicKeyB64u);
        setIsUnlocked(true);
        setStep("import");
      } else {
        const res = await unlockWalletWithPin(pin.trim());
        if (!res.ok) {
          setError("Incorrect PIN for this existing wallet.");
          return;
        }
        setHolderPub(res.publicKeyB64u ?? holderPub);
        setIsUnlocked(true);
        setStep("import");
      }
    } finally {
      setBusy(false);
    }
  }

  async function loadSamplePersona(key: "aarav" | "meera" | "kabir") {
    setError("");
    setBusy(true);
    setSelectedPersona(key);
    try {
      const res = await fetch(`/api/issuer/sample?persona=${key}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Failed to load sample persona.");
        return;
      }
      setXml(data.ekycXml);
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setXml(text);
    setSelectedPersona("uploaded");
  }

  async function handleVerifyAndIssue() {
    if (!holderPub || !xml.trim()) {
      setError("Please select a sample persona or provide signed e-KYC XML.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/issuer/ekyc/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ekycXml: xml, holderPub }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Verification failed.");
        return;
      }
      const payload = data.payload as IdentityCredentialPayload;
      // Replace previous demo identity card so switching personas (Aarav/Meera/Kabir) is effortless
      await clearIdentityCredentials();
      await saveIdentityCredential({
        id: payload.id,
        envelope: data.credential,
        payload,
        disclosures: data.disclosures,
        claims: data.derivedClaims,
        assurance: data.assurance,
        addedAt: Math.floor(Date.now() / 1000),
      });
      setIssuedResult({
        assurance: data.assurance,
        claims: data.derivedClaims,
        notice: data.notice,
      });
      setStep("done");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
        <Link href="/wallet" className="mb-4 inline-flex items-center gap-1.5 text-xs text-[#93A3BF] hover:text-[#E8EEF9]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Wallet
        </Link>

        <h1 className="text-xl font-bold text-[#E8EEF9]">Wallet Onboarding</h1>
        <p className="mt-1 text-xs text-[#93A3BF]">
          Create your keypair and verify a synthetic Offline e-KYC XML document.
        </p>

        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {step === "setup" ? (
          <form onSubmit={handleCreateOrUnlock} className="mt-5 tt-card p-5">
            <h2 className="text-base font-semibold text-[#E8EEF9]">
              {hasWallet ? "Unlock existing wallet" : "Step 1: Set a Wallet PIN"}
            </h2>
            <p className="mt-1 text-xs text-[#93A3BF]">
              {hasWallet
                ? "Enter your PIN to import or switch your identity credential."
                : "Generates a new Ed25519 keypair in IndexedDB encrypted with AES-GCM-256 (PBKDF2 600,000 iterations)."}
            </p>
            <label htmlFor="onboard-pin" className="mt-4 block text-xs font-medium text-[#93A3BF]">
              Wallet PIN (demo default: 1234)
            </label>
            <input
              id="onboard-pin"
              type="password"
              inputMode="numeric"
              className="tt-input mt-1.5"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
            />
            <button type="submit" disabled={busy} className="tt-btn-primary mt-4 w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {hasWallet ? "Unlock & Continue" : "Create Encrypted Keypair"}
            </button>
          </form>
        ) : null}

        {step === "import" && isUnlocked ? (
          <div className="mt-5 space-y-4">
            <div className="tt-card p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#E8EEF9]">
                  Step 2: Import Sample e-KYC
                </h2>
                <Badge tone="amber">SAMPLE DATA</Badge>
              </div>
              <p className="mt-1 text-xs text-[#93A3BF]">
                Choose a synthetic persona or upload/paste a signed Offline e-KYC XML file:
              </p>

              <div className="mt-3 space-y-2">
                {PERSONAS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    disabled={busy}
                    onClick={() => loadSamplePersona(p.key)}
                    className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${
                      selectedPersona === p.key
                        ? "border-[#2DD4BF] bg-[#2DD4BF]/10"
                        : "border-[#25345A] bg-[#0D1527] hover:border-[#2DD4BF]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#E8EEF9]">
                        {p.name} <span className="text-xs font-normal text-[#93A3BF]">(Age {p.age})</span>
                      </span>
                      <UserCheck className="h-4 w-4 text-[#2DD4BF]" />
                    </div>
                    <div className="mt-0.5 text-xs text-[#93A3BF]">{p.note}</div>
                  </button>
                ))}
              </div>

              <div className="mt-4">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#25345A] bg-[#0D1527] px-3 py-2.5 text-xs text-[#93A3BF] hover:border-[#2DD4BF]">
                  <Upload className="h-4 w-4" />
                  <span>Upload XML file</span>
                  <input type="file" accept=".xml,text/xml" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>

              <div className="mt-3">
                <label htmlFor="ekyc-xml" className="block text-xs font-medium text-[#93A3BF]">
                  Signed XML Preview
                </label>
                <textarea
                  id="ekyc-xml"
                  rows={5}
                  className="tt-input mt-1 font-mono text-[11px]"
                  placeholder="Select a persona above or paste signed Offline e-KYC XML…"
                  value={xml}
                  onChange={(e) => setXml(e.target.value)}
                />
              </div>

              <button
                type="button"
                disabled={busy || !xml.trim()}
                onClick={handleVerifyAndIssue}
                className="tt-btn-primary mt-4 w-full"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Verify XMLDSig &amp; Issue Credential
              </button>
            </div>
          </div>
        ) : null}

        {step === "done" && issuedResult ? (
          <div className="mt-5 tt-card p-6 text-center tt-glow-teal">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#2DD4BF]/15 text-[#2DD4BF]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-3 text-lg font-bold text-[#E8EEF9]">Signature Verified!</h2>
            <p className="mt-1 text-xs text-[#93A3BF]">{issuedResult.notice}</p>

            <div className="mt-4 rounded-xl border border-[#25345A] bg-[#0D1527] p-4 text-left">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#2DD4BF]">Derived Claims</span>
                <Badge tone="amber">{issuedResult.assurance === "sample" ? "SAMPLE DATA" : "UIDAI"}</Badge>
              </div>
              <dl className="space-y-1.5 text-xs">
                {Object.entries(issuedResult.claims).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <dt className="text-[#93A3BF]">{k}</dt>
                    <dd className="font-semibold text-[#E8EEF9]">{String(v)}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 border-t border-[#25345A] pt-2 text-[11px] text-[#2DD4BF]">
                ✓ Aadhaar number never stored. Only masked last-4 (0000) lives in the wallet.
              </div>
            </div>

            <button
              type="button"
              onClick={() => router.push("/wallet")}
              className="tt-btn-primary mt-5 w-full"
            >
              Go to Wallet
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
