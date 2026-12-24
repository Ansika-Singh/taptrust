"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  ShieldCheck,
  Wallet,
  LayoutDashboard,
  Radio,
  FileCheck2,
  BookOpen,
  Menu,
  X,
} from "lucide-react";

interface NavProps {
  chainMode?: "simulated" | "onchain";
}

export function TopNav({ chainMode }: NavProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const links = [
    { href: "/wallet", label: "Wallet", icon: Wallet },
    { href: "/owner", label: "Owner Console", icon: LayoutDashboard },
    { href: "/sim", label: "Reader Sim", icon: Radio },
    { href: "/verify", label: "Verify Proof", icon: FileCheck2 },
    { href: "/docs", label: "Docs", icon: BookOpen },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#DFDDD4] bg-[#F4F3EF]/92 backdrop-blur-md">
      <div className="tt-container flex h-16 items-center justify-between gap-4">
        {/* Brand */}
        <Link href="/" className="flex shrink-0 items-center gap-2.5 text-[#141619]">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#141619] text-white">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold tracking-tight">TapTrust</span>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {links.map((l) => {
            const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-[#FFFFFF] text-[#0F5132] shadow-xs ring-1 ring-[#DFDDD4]"
                    : "text-[#4A5160] hover:bg-[#ECEAE3] hover:text-[#141619]"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        {/* Right actions */}
        <div className="flex shrink-0 items-center gap-3">
          {chainMode ? (
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium lg:inline-flex ${
                chainMode === "onchain"
                  ? "border-[#B8D9C8] bg-[#E8F3EE] text-[#0F5132]"
                  : "border-[#EBD194] bg-[#FFF8E6] text-[#8A4B08]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  chainMode === "onchain" ? "bg-[#0F5132]" : "bg-[#B45309]"
                }`}
              />
              {chainMode === "onchain" ? "Polygon Amoy" : "Simulated chain"}
            </span>
          ) : null}

          <Link href="/wallet" className="tt-btn-primary hidden py-2 text-sm sm:inline-flex">
            Open Wallet
          </Link>

          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFDDD4] bg-white text-[#141619] md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {open ? (
        <div className="border-t border-[#DFDDD4] bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {links.map((l) => {
              const Icon = l.icon;
              const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-[#E8F3EE] text-[#0F5132]"
                      : "text-[#4A5160] hover:bg-[#F4F3EF] hover:text-[#141619]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {l.label}
                </Link>
              );
            })}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
