"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, Wallet, LayoutDashboard, Radio, FileCheck2, BookOpen } from "lucide-react";

interface NavProps {
  chainMode?: "simulated" | "onchain";
}

export function TopNav({ chainMode }: NavProps) {
  const pathname = usePathname();
  const links = [
    { href: "/wallet", label: "Wallet", icon: Wallet },
    { href: "/owner", label: "Owner", icon: LayoutDashboard },
    { href: "/sim", label: "Reader", icon: Radio },
    { href: "/verify", label: "Verify", icon: FileCheck2 },
    { href: "/docs", label: "Docs", icon: BookOpen },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#25345A] bg-[#0A1020]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold text-[#E8EEF9]">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#16223B] border border-[#2DD4BF]/40 text-[#2DD4BF]">
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          <span className="tracking-tight">TapTrust</span>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto">
          {links.map((l) => {
            const Icon = l.icon;
            const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition sm:text-sm ${
                  active
                    ? "bg-[#16223B] text-[#2DD4BF] border border-[#2DD4BF]/30"
                    : "text-[#93A3BF] hover:text-[#E8EEF9] hover:bg-[#111A2E]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{l.label}</span>
              </Link>
            );
          })}
        </nav>

        {chainMode ? (
          <span
            className={`hidden rounded-full border px-2.5 py-0.5 text-[11px] font-semibold md:inline-flex ${
              chainMode === "onchain"
                ? "border-[#2DD4BF]/40 bg-[#2DD4BF]/10 text-[#2DD4BF]"
                : "border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]"
            }`}
          >
            {chainMode === "onchain" ? "Polygon Amoy" : "Simulated chain"}
          </span>
        ) : null}
      </div>
    </header>
  );
}
