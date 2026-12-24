"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutDashboard, Lock, Loader2, AlertTriangle } from "lucide-react";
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
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <form onSubmit={handleSubmit} className="w-full tt-card p-6 sm:p-8 tt-glow-teal">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#A78BFA]/40 bg-[#16223B] text-[#A78BFA]">
            <LayoutDashboard className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#E8EEF9]">Owner Dashboard</h1>
          <p className="mt-1 text-xs text-[#93A3BF]">
            Dreamers Demo Space — manage devices, access policies, grants, revocations, and Merkle
            anchors.
          </p>

          <label htmlFor="owner-passcode" className="mt-5 block text-xs font-medium text-[#93A3BF]">
            Owner Passcode (demo: <code>demo1234</code>)
          </label>
          <input
            id="owner-passcode"
            type="password"
            className="tt-input mt-1.5"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            required
          />

          {error ? (
            <div className="mt-3 flex items-center gap-1.5 text-xs text-red-300">
              <AlertTriangle className="h-3.5 w-3.5" /> {error}
            </div>
          ) : null}

          <button type="submit" disabled={busy} className="tt-btn-primary mt-5 w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            Sign in as Owner
          </button>
        </form>
      </main>
    </div>
  );
}
