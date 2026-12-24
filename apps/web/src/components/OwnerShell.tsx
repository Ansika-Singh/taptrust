"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Cpu, Users, ShieldAlert, IndianRupee, LogOut } from "lucide-react";
import { TopNav } from "./TopNav";

export function OwnerShell({
  children,
  chainMode,
}: {
  children: React.ReactNode;
  chainMode?: "simulated" | "onchain";
}) {
  const pathname = usePathname();
  const router = useRouter();

  const tabs = [
    { href: "/owner/devices", label: "Devices", icon: Cpu },
    { href: "/owner/members", label: "Members & Grants", icon: Users },
    { href: "/owner/audit", label: "Audit & Proofs", icon: ShieldAlert },
    { href: "/owner/revenue", label: "Revenue", icon: IndianRupee },
  ];

  async function handleLogout() {
    await fetch("/api/owner/logout", { method: "POST" });
    router.push("/owner");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav chainMode={chainMode} />
      <div className="border-b border-[#25345A] bg-[#0D1527]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 overflow-x-auto px-4 py-2">
          <div className="flex items-center gap-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                    active
                      ? "bg-[#16223B] text-[#2DD4BF] border border-[#2DD4BF]/30"
                      : "text-[#93A3BF] hover:text-[#E8EEF9]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </Link>
              );
            })}
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-[#93A3BF] hover:text-red-300 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </div>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
