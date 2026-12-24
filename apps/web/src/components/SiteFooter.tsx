import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[#25345A] bg-[#080D1B] px-4 py-5 text-xs text-[#93A3BF]">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#2DD4BF]" />
          <p>
            Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI
            or the Government of India.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/verify" className="hover:text-[#E8EEF9]">
            Verifier
          </Link>
          <Link href="/sim" className="hover:text-[#E8EEF9]">
            Readers
          </Link>
          <Link href="/docs" className="hover:text-[#E8EEF9]">
            Docs
          </Link>
          <span className="text-[#6E80A3]">Team Dreamers · CIT Bengaluru</span>
        </div>
      </div>
    </footer>
  );
}
