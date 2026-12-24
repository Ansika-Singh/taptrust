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
  Check,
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
      <main className="tt-container flex-1 py-8 lg:py-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#DFDDD4] pb-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
              Holder Wallet PWA
            </div>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#141619]">
              Your Identity Wallet
            </h1>
            <p className="mt-1 text-sm text-[#525866]">
              Private keys stay encrypted inside your browser IndexedDB (AES-GCM-256).
            </p>
          </div>
          {keyRec ? (
            <button
              onClick={handleLock}
              className="tt-btn-secondary py-2 text-sm"
              aria-label="Lock wallet"
            >
              {unlocked ? (
                <>
                  <Unlock className="h-4 w-4 text-[#0F5132]" /> Lock Wallet
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4 text-[#8A4B08]" /> Locked
                </>
              )}
            </button>
          ) : null}
        </div>

        {loading ? (
          <div className="tt-card p-10 text-center text-sm text-[#525866]">Loading wallet…</div>
        ) : !keyRec ? (
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="tt-card p-8 sm:p-10 lg:col-span-7">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8F3EE] text-[#0F5132]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="mt-5 text-2xl font-bold text-[#141619]">
                Create your identity wallet
              </h2>
              <p className="mt-2 max-w-xl text-base text-[#4A5160]">
                Generate an Ed25519 keypair protected by a PIN and import a synthetic sample e-KYC
                credential in under 30 seconds. Your Aadhaar number is never stored.
              </p>
              <Link href="/wallet/onboard" className="tt-btn-primary mt-6 px-6 py-3 text-base">
                <Plus className="h-4.5 w-4.5" /> Set up Wallet
              </Link>
            </div>
            <div className="tt-card-muted p-8 lg:col-span-5">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#525866]">
                What gets stored locally
              </h3>
              <ul className="mt-4 space-y-3 text-sm text-[#4A5160]">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                  <span>Ed25519 keypair encrypted with PBKDF2-SHA256 (600,000 iterations)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                  <span>Derived selective-disclosure claims (ageOver18, ageOver21, city/state)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                  <span>Scoped group access grants and local consent history</span>
                </li>
              </ul>
            </div>
          </div>
        ) : !unlocked ? (
          <div className="mx-auto max-w-lg tt-card-elevated p-8">
            <form onSubmit={handleUnlock}>
              <div className="flex items-center gap-2.5 text-[#8A4B08]">
                <Lock className="h-5 w-5" />
                <h2 className="text-xl font-bold text-[#141619]">Wallet Locked</h2>
              </div>
              <p className="mt-1.5 text-sm text-[#525866]">
                Key ID: <code className="font-semibold text-[#141619]">{keyRec.kid}</code>
              </p>
              <label htmlFor="wallet-pin" className="mt-5 block text-sm font-medium text-[#374151]">
                Enter your PIN to decrypt your private key
              </label>
              <input
                id="wallet-pin"
                type="password"
                inputMode="numeric"
                className="tt-input mt-2"
                placeholder="e.g. 1234"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                required
              />
              {pinErr ? <p className="mt-2 text-sm text-[#991B1B]">{pinErr}</p> : null}
              <button type="submit" className="tt-btn-primary mt-5 w-full py-3">
                <KeyRound className="h-4 w-4" /> Unlock Wallet
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="mt-4 w-full text-center text-sm text-[#6C7382] hover:text-[#991B1B] cursor-pointer"
              >
                Reset demo wallet
              </button>
            </form>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left Main Column — Credentials */}
            <div className="space-y-6 lg:col-span-7 xl:col-span-8">
              <div className="flex flex-wrap gap-3">
                <Link href="/wallet/present" className="tt-btn-primary px-6 py-3 text-base">
                  <QrCode className="h-5 w-5" /> Tap to Present Pass
                </Link>
                <Link href="/wallet/onboard" className="tt-btn-secondary">
                  <Plus className="h-4 w-4" /> Import e-KYC
                </Link>
                <Link href="/wallet/join" className="tt-btn-secondary">
                  <UserPlus className="h-4 w-4" /> Join Group
                </Link>
                <Link href="/wallet/history" className="tt-btn-secondary">
                  <History className="h-4 w-4" /> History
                </Link>
              </div>

              <section className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#525866]">
                  Identity Credentials ({creds.length})
                </h2>
                {creds.length === 0 ? (
                  <div className="tt-card p-8 text-center text-sm text-[#525866]">
                    No identity credential yet.{" "}
                    <Link href="/wallet/onboard" className="font-semibold text-[#0F5132] underline">
                      Import sample e-KYC
                    </Link>
                  </div>
                ) : (
                  creds.map((c) => (
                    <div
                      key={c.id}
                      className="relative overflow-hidden rounded-2xl bg-[#141619] p-6 sm:p-8 text-white shadow-lg"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wider text-[#86EFAC]">
                            Derived Identity Credential
                          </div>
                          <div className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                            {String(c.claims.displayName || "Holder")}
                          </div>
                          <div className="mt-1 text-sm text-[#A1A7B3]">
                            Masked ID:{" "}
                            <code className="font-semibold text-white">
                              XXXX-XXXX-{String(c.claims.idLast4 || "0000")}
                            </code>{" "}
                            · Aadhaar number not stored
                          </div>
                        </div>
                        {c.assurance === "sample" ? (
                          <div className="rounded-md border border-[#EBD194] bg-[#FFF8E6] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#8A4B08]">
                            SAMPLE DATA
                          </div>
                        ) : null}
                      </div>

                      <div className="mt-6 flex flex-wrap gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            c.claims.ageOver18
                              ? "bg-[#0F5132] text-[#DCFCE7]"
                              : "bg-[#7F1D1D] text-[#FEE2E2]"
                          }`}
                        >
                          18+: {c.claims.ageOver18 ? "Yes" : "No"}
                        </span>
                        <span className="rounded-full bg-[#272B32] px-3 py-1 text-xs font-medium text-[#E5E7EB]">
                          21+: {c.claims.ageOver21 ? "Yes" : "No"}
                        </span>
                        {c.claims.residentCity ? (
                          <span className="rounded-full bg-[#272B32] px-3 py-1 text-xs font-medium text-[#E5E7EB]">
                            {String(c.claims.residentCity)}, {String(c.claims.residentState)}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-[#2D323B] pt-4 text-xs text-[#9DA3AF]">
                        <span>Expires {formatTimestamp(c.payload.exp)}</span>
                        <span className="font-mono">Issuer {c.payload.iss}</span>
                      </div>
                    </div>
                  ))
                )}
              </section>
            </div>

            {/* Right Sidebar Column — Grants & Security */}
            <div className="space-y-6 lg:col-span-5 xl:col-span-4">
              <section className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#525866]">
                  Access Grants ({grants.length})
                </h2>
                {grants.length === 0 ? (
                  <div className="tt-card p-6 text-sm text-[#525866]">
                    No group grants yet. Ask an owner for an invite link or{" "}
                    <Link
                      href="/wallet/join?token=INV-HOSTEL-DEMO"
                      className="font-semibold text-[#0F5132] underline"
                    >
                      try INV-HOSTEL-DEMO
                    </Link>
                    .
                  </div>
                ) : (
                  grants.map((g) => (
                    <div key={g.id} className="tt-card p-5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-[#141619]">Group: {g.payload.group}</div>
                        <Badge tone="teal">{g.kind}</Badge>
                      </div>
                      <div className="mt-2 text-sm text-[#4A5160]">
                        Devices:{" "}
                        {g.payload.deviceIds.length === 0
                          ? "All devices in group"
                          : g.payload.deviceIds.join(", ")}
                      </div>
                      <div className="mt-2 font-mono text-xs text-[#6C7382]">
                        {g.id.slice(0, 12)}… · Valid until {formatTimestamp(g.payload.exp)}
                      </div>
                    </div>
                  ))
                )}
              </section>

              <div className="tt-card-muted p-5 text-sm text-[#4A5160]">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Key ID: <code className="font-semibold text-[#141619]">{keyRec.kid}</code>
                  </span>
                  <button
                    onClick={handleReset}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#6C7382] hover:text-[#991B1B] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Reset
                  </button>
                </div>
                <div className="mt-3 flex items-start gap-2 text-xs text-[#8A4B08]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Private key is encrypted locally with AES-GCM-256 and PBKDF2-SHA256 (600,000
                    iterations).
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
