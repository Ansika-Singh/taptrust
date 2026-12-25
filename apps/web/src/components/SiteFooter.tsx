import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[#2D323B] bg-[#141619] text-[#B8BDC7]">
      <div className="tt-container py-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 text-white">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F5132] text-white">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <span className="text-sm font-bold tracking-tight">TapTrust</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#9DA3AF]">
              Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI
              or the Government of India.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-sm">
            <Link href="/upload" className="hover:text-white">
              Upload ID
            </Link>
            <Link href="/wallet" className="hover:text-white">
              Wallet
            </Link>
            <Link href="/verify" className="hover:text-white">
              Verify
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
