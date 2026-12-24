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
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
        <Link href="/wallet" className="mb-4 inline-flex items-center gap-1.5 text-xs text-[#93A3BF] hover:text-[#E8EEF9]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Wallet
        </Link>

        <h1 className="text-xl font-bold text-[#E8EEF9]">Consent &amp; Access History</h1>
        <p className="mt-1 text-xs text-[#93A3BF]">
          Stored locally in your wallet. Shows exactly what you approved sharing.
        </p>

        <div className="mt-5 space-y-3">
          {items.length === 0 ? (
            <div className="tt-card p-6 text-center text-sm text-[#93A3BF]">
              No presentations recorded yet. Tap a reader from{" "}
              <Link href="/wallet/present" className="text-[#2DD4BF] underline">
                Present Pass
              </Link>
              .
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="tt-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-[#E8EEF9]">{item.deviceName}</div>
                  <Badge tone={item.status === "approved" ? "teal" : "red"}>
                    {item.status === "approved" ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <XCircle className="h-3 w-3" />
                    )}
                    {item.status}
                  </Badge>
                </div>
                <div className="mt-1 text-[11px] text-[#6E80A3]">{formatTimestamp(item.ts)}</div>
                {item.sharedClaims.length > 0 || item.grantGroups.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1">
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
                <div className="mt-2 flex items-center gap-1 text-[11px] text-[#93A3BF]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#2DD4BF]" />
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
