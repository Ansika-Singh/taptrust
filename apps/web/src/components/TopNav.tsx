"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  ShieldCheck,
  Home,
  Upload,
  Wallet,
  ScanFace,
  Menu,
  X,
} from "lucide-react";

export function TopNav({ chainMode: _chainMode }: { chainMode?: "simulated" | "onchain" } = {}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const links = [
    { href: "/", label: "Home", icon: Home },
    { href: "/upload", label: "Upload ID", icon: Upload },
    { href: "/wallet", label: "Wallet", icon: Wallet },
    { href: "/verify", label: "Verify", icon: ScanFace },
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-[#DFDDD4] bg-[#F4F3EF]/92 backdrop-blur-md">
      <div className="tt-container flex h-16 items-center justify-between gap-4">
        {/* Brand */}
        <Link href="/" className="flex shrink-0 items-center gap-2.5 text-[#141619]">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F5132] text-white">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold tracking-tight">TapTrust</span>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {links.map((l) => {
            const Icon = l.icon;
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-white text-[#0F5132] shadow-xs ring-1 ring-[#DFDDD4]"
                    : "text-[#4A5160] hover:bg-[#ECEAE3] hover:text-[#141619]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {l.label}
              </Link>
            );
          })}
        </nav>

        {/* Right actions */}
        <div className="flex shrink-0 items-center gap-3">
          <Link href="/upload" className="tt-btn-primary hidden py-2 text-sm sm:inline-flex">
            <Upload className="h-4 w-4" />
            Upload Document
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
              const active = isActive(l.href);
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
