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
      <div className="border-b border-[#DFDDD4] bg-white">
        <div className="tt-container flex items-center justify-between gap-3 overflow-x-auto py-2.5">
          <div className="flex items-center gap-1.5">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition ${
                    active
                      ? "bg-[#E8F3EE] text-[#0F5132] ring-1 ring-[#B8D9C8]"
                      : "text-[#4A5160] hover:bg-[#F4F3EF] hover:text-[#141619]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </Link>
              );
            })}
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-[#525866] hover:bg-[#FEF2F2] hover:text-[#991B1B] cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </div>
      <main className="tt-container flex-1 py-8 lg:py-10">{children}</main>
    </div>
  );
}
