"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutDashboard, Lock, Loader2, AlertTriangle, Check } from "lucide-react";
import { TopNav } from "@/components/TopNav";

export default function OwnerLoginPage() {
  const router = useRouter();
  const [passcode, setPasscode] = useState("demo1234");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/owner/logout", { method: "GET" })
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated) router.replace("/owner/devices");
      })
      .catch(() => {});
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/owner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Login failed.");
        return;
      }
      router.push("/owner/devices");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="tt-container flex flex-1 items-center py-12">
        <div className="grid w-full items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3EE] text-[#0F5132]">
              <LayoutDashboard className="h-5 w-5" />
            </div>
            <h1 className="mt-5 text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl">
              Owner Console
            </h1>
            <p className="mt-2 max-w-lg text-base text-[#4A5160]">
              Manage Dreamers Demo Space readers, set claim policies and tariffs, revoke compromised
              grants, and anchor tamper-evident audit batches.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#4A5160]">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#0F5132]" /> No user accounts or personal data stored
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#0F5132]" /> Versioned policy bundles signed by server key
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#0F5132]" /> Instant revocation Merkle snapshot publishing
              </li>
            </ul>
          </div>

          <div className="lg:col-span-6 xl:col-span-5 xl:col-start-8">
            <form onSubmit={handleSubmit} className="tt-card-elevated p-7 sm:p-8">
              <h2 className="text-xl font-bold text-[#141619]">Sign in as Space Owner</h2>
              <label htmlFor="owner-passcode" className="mt-5 block text-sm font-medium text-[#374151]">
                Owner Passcode (demo: <code className="font-semibold text-[#141619]">demo1234</code>)
              </label>
              <input
                id="owner-passcode"
                type="password"
                className="tt-input mt-2"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                required
              />

              {error ? (
                <div className="mt-3 flex items-center gap-1.5 text-sm text-[#991B1B]">
                  <AlertTriangle className="h-4 w-4" /> {error}
                </div>
              ) : null}

              <button type="submit" disabled={busy} className="tt-btn-primary mt-5 w-full py-3 text-base">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                Sign in as Owner
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
