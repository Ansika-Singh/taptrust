"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Lock,
  Unlock,
  Plus,
  QrCode,
  History,
  KeyRound,
  AlertTriangle,
  Trash2,
  UserPlus,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Badge, formatTimestamp } from "@/components/UiBits";
import {
  getGrantCredentials,
  getIdentityCredentials,
  getUnlockedPrivateKey,
  getWalletKeyRecord,
  lockWallet,
  resetEntireWallet,
  unlockWalletWithPin,
  type StoredGrantCredential,
  type StoredIdentityCredential,
  type WalletKeyRecord,
} from "@/lib/wallet-db";

export default function WalletHomePage() {
  const [loading, setLoading] = useState(true);
  const [keyRec, setKeyRec] = useState<WalletKeyRecord | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [pinErr, setPinErr] = useState("");
  const [creds, setCreds] = useState<StoredIdentityCredential[]>([]);
  const [grants, setGrants] = useState<StoredGrantCredential[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    const rec = await getWalletKeyRecord();
    setKeyRec(rec);
    setUnlocked(Boolean(getUnlockedPrivateKey()));
    const [c, g] = await Promise.all([getIdentityCredentials(), getGrantCredentials()]);
    setCreds(c);
    setGrants(g);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setPinErr("");
    const res = await unlockWalletWithPin(pin);
    if (!res.ok) {
      setPinErr("Incorrect PIN. Try again.");
      return;
    }
    setPin("");
    setUnlocked(true);
  }

  function handleLock() {
    lockWallet();
    setUnlocked(false);
  }

  async function handleReset() {
    if (!confirm("Erase this local demo wallet and all stored credentials?")) return;
    await resetEntireWallet();
    await loadData();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[#E8EEF9]">TapTrust Wallet</h1>
            <p className="text-xs text-[#93A3BF]">
              Keys stay encrypted in your browser IndexedDB
            </p>
          </div>
          {keyRec ? (
            <button
              onClick={handleLock}
              className="tt-btn-secondary px-3 py-1.5 text-xs"
              aria-label="Lock wallet"
            >
              {unlocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5 text-[#2DD4BF]" /> Lock
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5 text-[#FBBF24]" /> Locked
                </>
              )}
            </button>
          ) : null}
        </div>

        {loading ? (
          <div className="tt-card p-6 text-center text-sm text-[#93A3BF]">Loading wallet…</div>
        ) : !keyRec ? (
          <div className="tt-card p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16223B] border border-[#2DD4BF]/30 text-[#2DD4BF]">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-[#E8EEF9]">Create your identity wallet</h2>
            <p className="mt-2 text-sm text-[#93A3BF]">
              Generate an Ed25519 keypair protected by a PIN and import a synthetic sample e-KYC
              credential in under 30 seconds.
            </p>
            <Link href="/wallet/onboard" className="tt-btn-primary mt-5 w-full">
              <Plus className="h-4 w-4" /> Set up Wallet
            </Link>
          </div>
        ) : !unlocked ? (
          <form onSubmit={handleUnlock} className="tt-card p-6">
            <div className="flex items-center gap-2 text-[#FBBF24]">
              <Lock className="h-5 w-5" />
              <h2 className="text-base font-semibold text-[#E8EEF9]">Wallet Locked</h2>
            </div>
            <p className="mt-1 text-xs text-[#93A3BF]">
              Key ID: <code className="text-[#E8EEF9]">{keyRec.kid}</code>
            </p>
            <label htmlFor="wallet-pin" className="mt-4 block text-xs font-medium text-[#93A3BF]">
              Enter your PIN to decrypt your private key
            </label>
            <input
              id="wallet-pin"
              type="password"
              inputMode="numeric"
              className="tt-input mt-1.5"
              placeholder="e.g. 1234"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
            />
            {pinErr ? <p className="mt-2 text-xs text-red-300">{pinErr}</p> : null}
            <button type="submit" className="tt-btn-primary mt-4 w-full">
              <KeyRound className="h-4 w-4" /> Unlock Wallet
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="mt-3 w-full text-center text-xs text-[#93A3BF] hover:text-red-300"
            >
              Reset demo wallet
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Primary Action */}
            <Link href="/wallet/present" className="tt-btn-primary w-full py-3.5 text-base tt-glow-teal">
              <QrCode className="h-5 w-5" /> Tap to Present Pass
            </Link>

            <div className="grid grid-cols-3 gap-2">
              <Link href="/wallet/onboard" className="tt-btn-secondary flex-col gap-1 py-2.5 text-xs">
                <Plus className="h-4 w-4 text-[#2DD4BF]" /> Import e-KYC
              </Link>
              <Link href="/wallet/join" className="tt-btn-secondary flex-col gap-1 py-2.5 text-xs">
                <UserPlus className="h-4 w-4 text-[#A78BFA]" /> Join Group
              </Link>
              <Link href="/wallet/history" className="tt-btn-secondary flex-col gap-1 py-2.5 text-xs">
                <History className="h-4 w-4 text-[#FBBF24]" /> History
              </Link>
            </div>

            {/* Identity Credentials */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#93A3BF]">
                Identity Credentials ({creds.length})
              </h2>
              {creds.length === 0 ? (
                <div className="tt-card p-4 text-center text-sm text-[#93A3BF]">
                  No identity credential yet.{" "}
                  <Link href="/wallet/onboard" className="text-[#2DD4BF] underline">
                    Import sample e-KYC
                  </Link>
                </div>
              ) : (
                creds.map((c) => (
                  <div
                    key={c.id}
                    className="relative overflow-hidden rounded-2xl border border-[#2DD4BF]/35 bg-gradient-to-br from-[#13223A] to-[#0D1628] p-4"
                  >
                    {c.assurance === "sample" ? (
                      <div className="pointer-events-none absolute right-2 top-2 rounded border border-[#FBBF24]/40 bg-[#FBBF24]/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#FBBF24]">
                        SAMPLE DATA
                      </div>
                    ) : null}
                    <div className="text-xs font-medium text-[#2DD4BF]">Derived Identity Card</div>
                    <div className="mt-1 text-lg font-semibold text-[#E8EEF9]">
                      {String(c.claims.displayName || "Holder")}
                    </div>
                    <div className="text-xs text-[#93A3BF]">
                      Masked ID: <code>XXXX-XXXX-{String(c.claims.idLast4 || "0000")}</code> (number
                      not stored)
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge tone={c.claims.ageOver18 ? "teal" : "red"}>
                        18+: {c.claims.ageOver18 ? "Yes" : "No"}
                      </Badge>
                      <Badge tone={c.claims.ageOver21 ? "teal" : "muted"}>
                        21+: {c.claims.ageOver21 ? "Yes" : "No"}
                      </Badge>
                      {c.claims.residentCity ? (
                        <Badge tone="violet">
                          {String(c.claims.residentCity)}, {String(c.claims.residentState)}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-3 text-[11px] text-[#6E80A3]">
                      Expires {formatTimestamp(c.payload.exp)} · Issuer {c.payload.iss}
                    </div>
                  </div>
                ))
              )}
            </section>

            {/* Grant Credentials */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#93A3BF]">
                Access Grants ({grants.length})
              </h2>
              {grants.length === 0 ? (
                <div className="tt-card p-4 text-center text-sm text-[#93A3BF]">
                  No group grants yet. Ask an owner for an invite link or{" "}
                  <Link href="/wallet/join?token=INV-HOSTEL-DEMO" className="text-[#A78BFA] underline">
                    try INV-HOSTEL-DEMO
                  </Link>
                  .
                </div>
              ) : (
                grants.map((g) => (
                  <div key={g.id} className="tt-card p-4">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold text-[#E8EEF9]">Group: {g.payload.group}</div>
                      <Badge tone="violet">{g.kind}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-[#93A3BF]">
                      Devices:{" "}
                      {g.payload.deviceIds.length === 0
                        ? "All devices in group"
                        : g.payload.deviceIds.join(", ")}
                    </div>
                    <div className="mt-2 text-[11px] text-[#6E80A3]">
                      Grant ID: {g.id.slice(0, 12)}… · Valid until {formatTimestamp(g.payload.exp)}
                    </div>
                  </div>
                ))
              )}
            </section>

            {/* Key Info */}
            <div className="rounded-xl border border-[#25345A] bg-[#0D1527] p-3 text-xs text-[#93A3BF]">
              <div className="flex items-center justify-between">
                <span>
                  Wallet Key ID: <code className="text-[#E8EEF9]">{keyRec.kid}</code>
                </span>
                <button
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 text-[#93A3BF] hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Reset
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#FBBF24]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Private key is AES-GCM encrypted with PBKDF2-SHA256 (600k iterations).
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
