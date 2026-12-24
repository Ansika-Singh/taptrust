"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, XCircle, ShieldCheck } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Badge, formatTimestamp } from "@/components/UiBits";
import { getConsentHistory, type ConsentHistoryItem } from "@/lib/wallet-db";

export default function WalletHistoryPage() {
  const [items, setItems] = useState<ConsentHistoryItem[]>([]);

  useEffect(() => {
    getConsentHistory().then(setItems);
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="tt-container flex-1 py-8 lg:py-12">
        <Link href="/wallet" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#525866] hover:text-[#141619]">
          <ArrowLeft className="h-4 w-4" /> Back to Wallet
        </Link>

        <h1 className="text-3xl font-bold tracking-tight text-[#141619]">
          Consent &amp; Access History
        </h1>
        <p className="mt-1 text-base text-[#4A5160]">
          Stored locally in your wallet. Shows exactly what you approved sharing.
        </p>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {items.length === 0 ? (
            <div className="tt-card p-8 text-center text-sm text-[#525866] md:col-span-2">
              No presentations recorded yet. Tap a reader from{" "}
              <Link href="/wallet/present" className="font-semibold text-[#0F5132] underline">
                Present Pass
              </Link>
              .
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="tt-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-base font-bold text-[#141619]">{item.deviceName}</div>
                  <Badge tone={item.status === "approved" ? "teal" : "red"}>
                    {item.status === "approved" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    {item.status}
                  </Badge>
                </div>
                <div className="mt-1 text-xs text-[#6C7382]">{formatTimestamp(item.ts)}</div>
                {item.sharedClaims.length > 0 || item.grantGroups.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.sharedClaims.map((c) => (
                      <Badge key={c} tone="teal">
                        Shared: {c}
                      </Badge>
                    ))}
                    {item.grantGroups.map((g) => (
                      <Badge key={g} tone="violet">
                        Grant: {g}
                      </Badge>
                    ))}
                  </div>
                ) : null}
                <div className="mt-3 flex items-center gap-1.5 text-xs text-[#4A5160]">
                  <ShieldCheck className="h-4 w-4 text-[#0F5132]" />
                  Withheld: {item.withheldClaims.join(", ")}
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
