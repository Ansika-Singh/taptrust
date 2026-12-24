"use client";

import React from "react";

export function Badge({
  children,
  tone = "teal",
  className = "",
}: {
  children: React.ReactNode;
  tone?: "teal" | "amber" | "violet" | "red" | "muted";
  className?: string;
}) {
  const styles: Record<string, string> = {
    teal: "border-[#B8D9C8] bg-[#E8F3EE] text-[#0F5132]",
    amber: "border-[#EBD194] bg-[#FFF8E6] text-[#8A4B08]",
    violet: "border-[#D6D3CB] bg-[#F1F0EC] text-[#2D323B]",
    red: "border-[#F3C4C4] bg-[#FEF2F2] text-[#991B1B]",
    muted: "border-[#DFDDD4] bg-[#F4F3EF] text-[#525866]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function formatRupees(paise: number | null | undefined): string {
  const val = (paise ?? 0) / 100;
  return `₹${val.toFixed(2)}`;
}

export function formatTimestamp(tsSec: number | null | undefined): string {
  if (!tsSec) return "—";
  return new Date(tsSec * 1000).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortHash(val: string | null | undefined, n = 10): string {
  if (!val) return "—";
  if (val.length <= n * 2 + 2) return val;
  return `${val.slice(0, n)}…${val.slice(-6)}`;
}
