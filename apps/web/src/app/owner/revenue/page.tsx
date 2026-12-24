"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IndianRupee, Zap, CheckCircle2 } from "lucide-react";
import { OwnerShell } from "@/components/OwnerShell";
import { Badge, formatRupees, formatTimestamp } from "@/components/UiBits";

interface RevenueData {
  paymentProvider: "mock" | "razorpay";
  summary: {
    totalRevenuePaise: number;
    pendingPaise: number;
    totalSessions: number;
    closedSessions: number;
    activeSessions: number;
  };
  byDevice: Record<string, { name: string; sessions: number; revenuePaise: number }>;
  sessions: {
    id: string;
    deviceId: string;
    pseudonym: string;
    startTs: number;
    endTs: number | null;
    unit: string;
    units: string;
    amountPaise: number | null;
    status: string;
    paymentRef: string | null;
  }[];
}

export default function OwnerRevenuePage() {
  const router = useRouter();
  const [data, setData] = useState<RevenueData | null>(null);

  useEffect(() => {
    fetch("/api/owner/revenue")
      .then((res) => {
        if (res.status === 401) {
          router.replace("/owner");
          return null;
        }
        return res.json();
      })
      .then((d) => {
        if (d) setData(d);
      });
  }, [router]);

  if (!data) {
    return (
      <OwnerShell>
        <div className="tt-card p-8 text-center text-sm text-[#93A3BF]">Loading revenue…</div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EEF9]">Revenue &amp; Metered Sessions</h1>
          <p className="text-sm text-[#93A3BF]">
            Integer-paise billing for smart lockers and EV chargers with signed receipts.
          </p>
        </div>
        <Badge tone="amber">
          {data.paymentProvider === "razorpay" ? "Razorpay Test Mode" : "MOCK PAYMENT (no money moves)"}
        </Badge>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <div className="tt-card p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#93A3BF]">
            <IndianRupee className="h-3.5 w-3.5 text-[#2DD4BF]" /> Total Collected
          </div>
          <div className="mt-1 text-2xl font-bold text-[#2DD4BF]">
            {formatRupees(data.summary.totalRevenuePaise)}
          </div>
        </div>
        <div className="tt-card p-4">
          <div className="text-xs text-[#93A3BF]">Awaiting Payment</div>
          <div className="mt-1 text-2xl font-bold text-[#FBBF24]">
            {formatRupees(data.summary.pendingPaise)}
          </div>
        </div>
        <div className="tt-card p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#93A3BF]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#A78BFA]" /> Closed Sessions
          </div>
          <div className="mt-1 text-2xl font-bold text-[#E8EEF9]">{data.summary.closedSessions}</div>
        </div>
        <div className="tt-card p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#93A3BF]">
            <Zap className="h-3.5 w-3.5 text-[#FBBF24]" /> Active Now
          </div>
          <div className="mt-1 text-2xl font-bold text-[#E8EEF9]">{data.summary.activeSessions}</div>
        </div>
      </div>

      <div className="tt-card p-5">
        <h2 className="text-base font-semibold text-[#E8EEF9]">Session Ledger</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#25345A] text-[#93A3BF]">
              <tr>
                <th className="py-2 pr-3">Session</th>
                <th className="py-2 pr-3">Device</th>
                <th className="py-2 pr-3">Started</th>
                <th className="py-2 pr-3">Usage</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Payment Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#25345A]/60">
              {data.sessions.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 pr-3 font-mono text-[#E8EEF9]">{s.id}</td>
                  <td className="py-2 pr-3 font-mono text-[#93A3BF]">{s.deviceId}</td>
                  <td className="py-2 pr-3 text-[#93A3BF]">{formatTimestamp(s.startTs)}</td>
                  <td className="py-2 pr-3 text-[#E8EEF9]">
                    {Number(s.units)} {s.unit}
                  </td>
                  <td className="py-2 pr-3 font-semibold text-[#2DD4BF]">
                    {formatRupees(s.amountPaise)}
                  </td>
                  <td className="py-2 pr-3">
                    <Badge tone={s.status === "closed" || s.status === "paid" ? "teal" : "amber"}>
                      {s.status}
                    </Badge>
                  </td>
                  <td className="py-2 font-mono text-[#6E80A3]">{s.paymentRef || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </OwnerShell>
  );
}
