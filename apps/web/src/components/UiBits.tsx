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
    teal: "border-[#2DD4BF]/40 bg-[#2DD4BF]/12 text-[#2DD4BF]",
    amber: "border-[#FBBF24]/40 bg-[#FBBF24]/12 text-[#FBBF24]",
    violet: "border-[#A78BFA]/40 bg-[#A78BFA]/12 text-[#A78BFA]",
    red: "border-red-400/40 bg-red-500/12 text-red-300",
    muted: "border-[#25345A] bg-[#16223B] text-[#93A3BF]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[tone]} ${className}`}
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
