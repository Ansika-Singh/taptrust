import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[#2D323B] bg-[#141619] text-[#B8BDC7]">
      <div className="tt-container py-10">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-start">
          <div className="max-w-lg">
            <div className="flex items-center gap-2.5 text-white">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F5132] text-white">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <span className="text-base font-bold tracking-tight">TapTrust</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#9DA3AF]">
              Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI
              or the Government of India.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-white">
                Product
              </span>
              <Link href="/wallet" className="hover:text-white">
                Wallet PWA
              </Link>
              <Link href="/owner" className="hover:text-white">
                Owner Console
              </Link>
              <Link href="/sim" className="hover:text-white">
                Reader Simulator
              </Link>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-white">
                Trust
              </span>
              <Link href="/verify" className="hover:text-white">
                Public Verifier
              </Link>
              <Link href="/docs" className="hover:text-white">
                Documentation
              </Link>
              <a
                href="https://github.com/Ansika-Singh/taptrust"
                target="_blank"
                rel="noreferrer"
                className="hover:text-white"
              >
                GitHub Source
              </a>
            </div>
            <div className="col-span-2 mt-2 flex flex-col gap-1 sm:col-span-1 sm:mt-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-white">
                Team
              </span>
              <span className="text-[#9DA3AF]">Team Dreamers</span>
              <span className="text-xs text-[#7E8594]">Ansika Singh · Bishnu Kumar Sardar</span>
              <span className="text-xs text-[#7E8594]">CIT Bengaluru</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
