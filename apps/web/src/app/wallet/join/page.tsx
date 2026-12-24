"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, UserPlus, AlertTriangle, Lock } from "lucide-react";
import type { GrantCredentialPayload } from "@taptrust/core";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/UiBits";
import {
  getUnlockedPrivateKey,
  getWalletKeyRecord,
  saveGrantCredential,
  unlockWalletWithPin,
} from "@/lib/wallet-db";

export default function WalletJoinPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [pin, setPin] = useState("1234");
  const [holderPub, setHolderPub] = useState<string | null>(null);
  const [needsUnlock, setNeedsUnlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [acceptedGrant, setAcceptedGrant] = useState<GrantCredentialPayload | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("token");
    if (t) setToken(t);

    (async () => {
      const rec = await getWalletKeyRecord();
      if (!rec) {
        setError("Create a wallet first in Onboarding before accepting an invite.");
        return;
      }
      setHolderPub(rec.publicKeyB64u);
      if (!getUnlockedPrivateKey()) {
        setNeedsUnlock(true);
      }
    })();
  }, []);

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

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    if (!holderPub || !token.trim()) {
      setError("Invite token and unlocked wallet are required.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/invites/${encodeURIComponent(token.trim())}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holderPub }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Could not accept invite.");
        return;
      }
      const payload = data.payload as GrantCredentialPayload;
      await saveGrantCredential({
        id: payload.id,
        envelope: data.grant,
        payload,
        kind: data.kind,
        addedAt: Math.floor(Date.now() / 1000),
      });
      setAcceptedGrant(payload);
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

        <h1 className="text-xl font-bold text-[#E8EEF9]">Accept Group Invite</h1>
        <p className="mt-1 text-xs text-[#93A3BF]">
          Receive a signed access grant credential for doors, labs, or EV chargers.
        </p>

        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {needsUnlock ? (
          <form onSubmit={handleUnlock} className="mt-5 tt-card p-5">
            <div className="flex items-center gap-2 text-[#FBBF24]">
              <Lock className="h-4 w-4" />
              <span className="text-sm font-semibold text-[#E8EEF9]">Unlock Wallet First</span>
            </div>
            <input
              type="password"
              inputMode="numeric"
              className="tt-input mt-3"
              placeholder="PIN (demo: 1234)"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <button type="submit" className="tt-btn-primary mt-3 w-full">
              Unlock
            </button>
          </form>
        ) : null}

        {!acceptedGrant && !needsUnlock ? (
          <form onSubmit={handleAccept} className="mt-5 tt-card p-5">
            <label htmlFor="invite-token" className="block text-xs font-medium text-[#93A3BF]">
              Invite Token
            </label>
            <input
              id="invite-token"
              type="text"
              className="tt-input mt-1.5 font-mono uppercase"
              placeholder="INV-HOSTEL-DEMO"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
            />
            <button type="submit" disabled={busy || !holderPub} className="tt-btn-primary mt-4 w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Accept &amp; Store Grant
            </button>
          </form>
        ) : null}

        {acceptedGrant ? (
          <div className="mt-5 tt-card p-6 text-center tt-glow-teal">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#2DD4BF]" />
            <h2 className="mt-3 text-lg font-bold text-[#E8EEF9]">Grant Received!</h2>
            <div className="mt-3 flex justify-center gap-2">
              <Badge tone="violet">Group: {acceptedGrant.group}</Badge>
            </div>
            <p className="mt-2 text-xs text-[#93A3BF]">
              Grant ID: <code>{acceptedGrant.id.slice(0, 12)}…</code>
            </p>
            <button onClick={() => router.push("/wallet")} className="tt-btn-primary mt-5 w-full">
              Go to Wallet
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
