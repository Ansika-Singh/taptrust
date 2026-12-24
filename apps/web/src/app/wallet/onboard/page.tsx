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
  { key: "aarav", name: "Aarav Rao", age: "22", note: "Adult · Bengaluru — passes 18+ and 21+ checks" },
  { key: "meera", name: "Meera Nair", age: "17", note: "Minor · Mysuru — denied on 18+ check (ERR_CLAIM_FAIL)" },
  { key: "kabir", name: "Kabir Shah", age: "24", note: "Adult · Pune — no group grant (ERR_GRANT_MISSING)" },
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
      <main className="tt-container flex-1 py-8 lg:py-12">
        <Link href="/wallet" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#525866] hover:text-[#141619]">
          <ArrowLeft className="h-4 w-4" /> Back to Wallet
        </Link>

        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-[#141619]">Wallet Onboarding</h1>
          <p className="mt-1.5 text-base text-[#4A5160]">
            Create your encrypted keypair and verify a synthetic Offline e-KYC XML document.
          </p>
        </div>

        {error ? (
          <div className="mt-5 flex max-w-3xl items-start gap-2.5 rounded-xl border border-[#F3C4C4] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {step === "setup" ? (
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <form onSubmit={handleCreateOrUnlock} className="tt-card-elevated p-7 sm:p-8 lg:col-span-6">
              <h2 className="text-xl font-bold text-[#141619]">
                {hasWallet ? "Unlock existing wallet" : "Step 1: Set a Wallet PIN"}
              </h2>
              <p className="mt-1.5 text-sm text-[#4A5160]">
                {hasWallet
                  ? "Enter your PIN to import or switch your identity credential."
                  : "Generates an Ed25519 keypair in IndexedDB encrypted with AES-GCM-256 (PBKDF2 600,000 iterations)."}
              </p>
              <label htmlFor="onboard-pin" className="mt-5 block text-sm font-medium text-[#374151]">
                Wallet PIN (demo default: 1234)
              </label>
              <input
                id="onboard-pin"
                type="password"
                inputMode="numeric"
                className="tt-input mt-2"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                required
              />
              <button type="submit" disabled={busy} className="tt-btn-primary mt-5 w-full py-3">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {hasWallet ? "Unlock & Continue" : "Create Encrypted Keypair"}
              </button>
            </form>

            <div className="tt-card-muted p-7 lg:col-span-6">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#525866]">
                Why we ask for a PIN
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#4A5160]">
                Unlike cloud wallets, your private key never touches our server. Your PIN derives an
                AES-GCM encryption key locally in WebCrypto so only you can sign access passes.
              </p>
            </div>
          </div>
        ) : null}

        {step === "import" && isUnlocked ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Persona Picker */}
            <div className="tt-card p-6 sm:p-7 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#141619]">Select Sample Persona</h2>
                <Badge tone="amber">SAMPLE DATA</Badge>
              </div>
              <p className="mt-1.5 text-sm text-[#4A5160]">
                Pick a synthetic persona or upload your own signed Offline e-KYC XML file:
              </p>

              <div className="mt-4 space-y-3">
                {PERSONAS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    disabled={busy}
                    onClick={() => loadSamplePersona(p.key)}
                    className={`w-full rounded-xl border p-4 text-left transition cursor-pointer ${
                      selectedPersona === p.key
                        ? "border-[#0F5132] bg-[#E8F3EE]"
                        : "border-[#DFDDD4] bg-[#F9F8F5] hover:border-[#A9A69A]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base font-semibold text-[#141619]">
                        {p.name}{" "}
                        <span className="text-sm font-normal text-[#525866]">(Age {p.age})</span>
                      </span>
                      <UserCheck className="h-4.5 w-4.5 text-[#0F5132]" />
                    </div>
                    <div className="mt-1 text-xs text-[#4A5160]">{p.note}</div>
                  </button>
                ))}
              </div>

              <div className="mt-4">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#C8C5B9] bg-[#F9F8F5] px-4 py-3 text-sm font-medium text-[#4A5160] hover:border-[#0F5132] hover:text-[#141619]">
                  <Upload className="h-4 w-4" />
                  <span>Upload XML file</span>
                  <input type="file" accept=".xml,text/xml" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            </div>

            {/* XML Preview & Submit */}
            <div className="tt-card flex flex-col justify-between p-6 sm:p-7 lg:col-span-7">
              <div>
                <label htmlFor="ekyc-xml" className="block text-sm font-semibold text-[#141619]">
                  Signed XML Payload Preview
                </label>
                <p className="mt-1 text-xs text-[#6C7382]">
                  The issuer verifies the RSA-SHA256 XMLDSig signature in memory and immediately
                  discards this XML.
                </p>
                <textarea
                  id="ekyc-xml"
                  rows={10}
                  className="tt-input mt-3 font-mono text-xs leading-relaxed"
                  placeholder="Select a persona on the left or paste signed Offline e-KYC XML…"
                  value={xml}
                  onChange={(e) => setXml(e.target.value)}
                />
              </div>

              <button
                type="button"
                disabled={busy || !xml.trim()}
                onClick={handleVerifyAndIssue}
                className="tt-btn-primary mt-5 w-full py-3 text-base"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Verify XMLDSig &amp; Issue Credential
              </button>
            </div>
          </div>
        ) : null}

        {step === "done" && issuedResult ? (
          <div className="mt-8 mx-auto max-w-2xl tt-card-elevated p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F3EE] text-[#0F5132]">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-[#141619]">Signature Verified!</h2>
                <p className="text-sm text-[#4A5160]">{issuedResult.notice}</p>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                  Derived Claims Issued
                </span>
                <Badge tone="amber">
                  {issuedResult.assurance === "sample" ? "SAMPLE DATA" : "UIDAI"}
                </Badge>
              </div>
              <dl className="grid gap-2.5 sm:grid-cols-2 text-sm">
                {Object.entries(issuedResult.claims).map(([k, v]) => (
                  <div key={k} className="flex justify-between rounded-lg bg-white px-3 py-2 border border-[#ECEAE3]">
                    <dt className="text-[#525866]">{k}</dt>
                    <dd className="font-semibold text-[#141619]">{String(v)}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 text-xs font-medium text-[#0F5132]">
                ✓ Aadhaar number never stored. Only masked last-4 (0000) lives in the wallet.
              </div>
            </div>

            <button
              type="button"
              onClick={() => router.push("/wallet")}
              className="tt-btn-primary mt-6 w-full py-3 text-base"
            >
              Go to Wallet
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
