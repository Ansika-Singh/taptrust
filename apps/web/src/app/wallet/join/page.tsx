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
      <main className="tt-container flex-1 py-8 lg:py-12">
        <Link href="/wallet" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#525866] hover:text-[#141619]">
          <ArrowLeft className="h-4 w-4" /> Back to Wallet
        </Link>

        <div className="mx-auto max-w-lg">
          <h1 className="text-3xl font-bold tracking-tight text-[#141619]">Accept Group Invite</h1>
          <p className="mt-1.5 text-base text-[#4A5160]">
            Receive a signed access grant credential for doors, labs, or EV chargers.
          </p>

          {error ? (
            <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#F3C4C4] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {needsUnlock ? (
            <form onSubmit={handleUnlock} className="mt-6 tt-card-elevated p-7">
              <div className="flex items-center gap-2 text-[#8A4B08]">
                <Lock className="h-5 w-5" />
                <span className="text-base font-bold text-[#141619]">Unlock Wallet First</span>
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
                Unlock
              </button>
            </form>
          ) : null}

          {!acceptedGrant && !needsUnlock ? (
            <form onSubmit={handleAccept} className="mt-6 tt-card-elevated p-7">
              <label htmlFor="invite-token" className="block text-sm font-medium text-[#374151]">
                Invite Token
              </label>
              <input
                id="invite-token"
                type="text"
                className="tt-input mt-2 font-mono uppercase tracking-wider"
                placeholder="INV-HOSTEL-DEMO"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
              <button type="submit" disabled={busy || !holderPub} className="tt-btn-primary mt-5 w-full py-3">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Accept &amp; Store Grant
              </button>
            </form>
          ) : null}

          {acceptedGrant ? (
            <div className="mt-6 tt-card-elevated p-8 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-[#0F5132]" />
              <h2 className="mt-3 text-2xl font-bold text-[#141619]">Grant Received!</h2>
              <div className="mt-3 flex justify-center">
                <Badge tone="teal">Group: {acceptedGrant.group}</Badge>
              </div>
              <p className="mt-3 text-xs text-[#6C7382]">
                Grant ID: <code>{acceptedGrant.id.slice(0, 12)}…</code>
              </p>
              <button onClick={() => router.push("/wallet")} className="tt-btn-primary mt-6 w-full py-3">
                Go to Wallet
              </button>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
