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
        <div className="tt-card p-10 text-center text-sm text-[#525866]">Loading revenue…</div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#141619]">
            Revenue &amp; Metered Sessions
          </h1>
          <p className="mt-1 text-sm text-[#525866]">
            Integer-paise billing for smart lockers and EV chargers with signed receipts.
          </p>
        </div>
        <Badge tone="amber">
          {data.paymentProvider === "razorpay" ? "Razorpay Test Mode" : "MOCK PAYMENT (no money moves)"}
        </Badge>
      </div>

      <div className="mb-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="tt-card p-5">
          <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#6C7382]">
            <IndianRupee className="h-3.5 w-3.5 text-[#0F5132]" /> Total Collected
          </div>
          <div className="mt-1.5 text-3xl font-bold text-[#0F5132]">
            {formatRupees(data.summary.totalRevenuePaise)}
          </div>
        </div>
        <div className="tt-card p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#6C7382]">
            Awaiting Payment
          </div>
          <div className="mt-1.5 text-3xl font-bold text-[#8A4B08]">
            {formatRupees(data.summary.pendingPaise)}
          </div>
        </div>
        <div className="tt-card p-5">
          <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#6C7382]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#0F5132]" /> Closed Sessions
          </div>
          <div className="mt-1.5 text-3xl font-bold text-[#141619]">
            {data.summary.closedSessions}
          </div>
        </div>
        <div className="tt-card p-5">
          <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#6C7382]">
            <Zap className="h-3.5 w-3.5 text-[#8A4B08]" /> Active Now
          </div>
          <div className="mt-1.5 text-3xl font-bold text-[#141619]">
            {data.summary.activeSessions}
          </div>
        </div>
      </div>

      <div className="tt-card p-6">
        <h2 className="text-lg font-bold text-[#141619]">Session Ledger</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#DFDDD4] text-xs uppercase tracking-wider text-[#6C7382]">
              <tr>
                <th className="py-2.5 pr-4">Session</th>
                <th className="py-2.5 pr-4">Device</th>
                <th className="py-2.5 pr-4">Started</th>
                <th className="py-2.5 pr-4">Usage</th>
                <th className="py-2.5 pr-4">Amount</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Payment Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE3]">
              {data.sessions.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 pr-4 font-mono text-xs text-[#141619]">{s.id}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#525866]">{s.deviceId}</td>
                  <td className="py-3 pr-4 text-xs text-[#525866]">{formatTimestamp(s.startTs)}</td>
                  <td className="py-3 pr-4 text-[#141619]">
                    {Number(s.units)} {s.unit}
                  </td>
                  <td className="py-3 pr-4 font-semibold text-[#0F5132]">
                    {formatRupees(s.amountPaise)}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge tone={s.status === "closed" || s.status === "paid" ? "teal" : "amber"}>
                      {s.status}
                    </Badge>
                  </td>
                  <td className="py-3 font-mono text-xs text-[#6C7382]">{s.paymentRef || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </OwnerShell>
  );
}
