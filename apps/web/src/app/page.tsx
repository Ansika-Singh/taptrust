import Link from "next/link";
import {
  ShieldCheck,
  Smartphone,
  Cpu,
  LayoutDashboard,
  Lock,
  CheckCircle2,
  ArrowRight,
  Fingerprint,
  Link2,
  Radio,
  Zap,
  FileCheck2,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { getServerConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function LandingPage() {
  const cfg = getServerConfig();

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav chainMode={cfg.chainMode} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:py-16">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-[#25345A] bg-gradient-to-br from-[#111A2E] via-[#0E1629] to-[#0A1020] p-7 sm:p-12 tt-glow-teal">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2DD4BF]/40 bg-[#2DD4BF]/10 px-3 py-1 text-xs font-semibold text-[#2DD4BF]">
              <ShieldCheck className="h-3.5 w-3.5" /> Smartify the Physical World
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                cfg.chainMode === "onchain"
                  ? "border-[#2DD4BF]/40 bg-[#2DD4BF]/10 text-[#2DD4BF]"
                  : "border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]"
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              {cfg.chainMode === "onchain" ? "Polygon Amoy" : "Simulated chain"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/10 px-3 py-1 text-xs font-semibold text-[#A78BFA]">
              Team Dreamers · CIT Bengaluru
            </span>
          </div>

          <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight text-[#E8EEF9] sm:text-5xl">
            Prove a claim,{" "}
            <span className="bg-gradient-to-r from-[#2DD4BF] to-[#A78BFA] bg-clip-text text-transparent">
              never your identity.
            </span>
          </h1>

          <p className="mt-4 max-w-2xl text-base text-[#93A3BF] sm:text-lg">
            TapTrust is a consent-first identity wallet that lets a phone prove{" "}
            <span className="font-medium text-[#E8EEF9]">
              &ldquo;18+ and a registered member&rdquo;
            </span>{" "}
            to an ESP32-class reader — opening doors, unlocking lockers, or starting metered EV
            chargers with tamper-evident logs anchored on-chain, without the device ever seeing who
            you are.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/wallet" className="tt-btn-primary">
              <Smartphone className="h-4 w-4" />
              Open Wallet
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/owner" className="tt-btn-secondary">
              <LayoutDashboard className="h-4 w-4 text-[#A78BFA]" />
              Owner Dashboard
            </Link>
            <Link href="/sim" className="tt-btn-secondary">
              <Radio className="h-4 w-4 text-[#FBBF24]" />
              Simulated Reader
            </Link>
          </div>
        </section>

        {/* 3-Step Explainer */}
        <section className="mt-14">
          <h2 className="text-xl font-semibold text-[#E8EEF9] sm:text-2xl">How TapTrust works</h2>
          <p className="mt-1 text-sm text-[#93A3BF]">
            Zero ID photocopies. Zero raw Aadhaar numbers stored. Works even when Wi-Fi drops.
          </p>

          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {[
              {
                step: "01",
                icon: Fingerprint,
                color: "text-[#2DD4BF]",
                title: "Derive minimal claims",
                desc: "Import a signed Offline e-KYC XML file. The issuer verifies the RSA-SHA256 XMLDSig signature in memory, issues salted selective-disclosure claims (ageOver18, ageOver21), and immediately discards the XML.",
              },
              {
                step: "02",
                icon: Lock,
                color: "text-[#A78BFA]",
                title: "Consent before every tap",
                desc: "The wallet verifies the reader's signed challenge, then shows exactly what will be shared — and what will NOT be learned (name, Aadhaar number, address). You tap Approve to sign a 30-second nonce-bound pass.",
              },
              {
                step: "03",
                icon: Cpu,
                color: "text-[#FBBF24]",
                title: "Offline edge verification",
                desc: "The reader runs the pure TapTrust verifier against its cached signed policy & revocation snapshot. Events are hash-chained with a per-device pseudonym and anchored as Merkle roots.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="tt-card p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16223B] border border-[#25345A]">
                      <Icon className={`h-5 w-5 ${item.color}`} />
                    </span>
                    <span className="text-xs font-bold tracking-widest text-[#566A94]">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#E8EEF9]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#93A3BF]">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Architecture Flow */}
        <section className="mt-14 tt-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#E8EEF9] sm:text-xl">
                End-to-End Trust Architecture
              </h2>
              <p className="text-sm text-[#93A3BF]">
                Same Ed25519 verification logic in TypeScript core, browser reader, and ESP32
                firmware.
              </p>
            </div>
            <Link href="/verify" className="tt-btn-secondary text-xs">
              <FileCheck2 className="h-3.5 w-3.5 text-[#2DD4BF]" />
              Try Public Verifier
            </Link>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-5">
            {[
              { label: "Sample e-KYC XML", sub: "XMLDSig RSA-SHA256", accent: "border-[#2DD4BF]/40" },
              { label: "TapTrust Issuer", sub: "Issues ttc1 · 0 PII", accent: "border-[#2DD4BF]/40" },
              { label: "Holder Wallet PWA", sub: "AES-GCM + Consent", accent: "border-[#A78BFA]/40" },
              { label: "Edge Reader", sub: "Offline verifyPass()", accent: "border-[#FBBF24]/40" },
              { label: "Merkle Anchor", sub: "Tamper-evident log", accent: "border-[#2DD4BF]/40" },
            ].map((node, i) => (
              <div
                key={node.label}
                className={`relative rounded-xl border ${node.accent} bg-[#0D1527] p-4 text-center`}
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E80A3]">
                  0{i + 1}
                </div>
                <div className="mt-1 text-sm font-semibold text-[#E8EEF9]">{node.label}</div>
                <div className="mt-1 text-xs text-[#93A3BF]">{node.sub}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Quick Demo Scenarios */}
        <section className="mt-14 grid gap-4 md:grid-cols-2">
          <div className="tt-card p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#E8EEF9]">
              <Zap className="h-4 w-4 text-[#2DD4BF]" /> Seeded Demo Scenarios
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#93A3BF]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2DD4BF]" />
                <span>
                  <strong className="text-[#E8EEF9]">Hostel Gate A</strong> — requires{" "}
                  <code>ageOver18=true</code> + <code>hostel-a</code> grant (code{" "}
                  <code>GATEA001</code>)
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" />
                <span>
                  <strong className="text-[#E8EEF9]">Smart Locker 07</strong> — metered ₹2/min (min
                  ₹5) with mock UPI &amp; signed receipt (code <code>LOCKR007</code>)
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" />
                <span>
                  <strong className="text-[#E8EEF9]">EV Charger 02</strong> — requires{" "}
                  <code>lab-b</code> grant, ₹12/kWh (code <code>EVCHG002</code>)
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2DD4BF]" />
                <span>
                  <strong className="text-[#E8EEF9]">Owner Login</strong> — demo passcode{" "}
                  <code>demo1234</code>
                </span>
              </li>
            </ul>
          </div>

          <div className="tt-card p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#E8EEF9]">
              <ShieldCheck className="h-4 w-4 text-[#FBBF24]" /> Honest Disclosure
            </h3>
            <p className="mt-2 text-sm text-[#93A3BF]">
              This hackathon prototype clearly labels every simulated component:
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-3 py-1 text-[#FBBF24]">
                SAMPLE DATA (synthetic e-KYC cert)
              </span>
              <span className="rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-3 py-1 text-[#FBBF24]">
                {cfg.chainMode === "onchain" ? "Polygon Amoy live" : "Simulated chain ledger"}
              </span>
              <span className="rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-3 py-1 text-[#FBBF24]">
                {cfg.paymentProvider === "razorpay" ? "Razorpay test mode" : "MOCK PAYMENT (₹0 moves)"}
              </span>
              <span className="rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/10 px-3 py-1 text-[#A78BFA]">
                Simulated reader (browser)
              </span>
              <span className="rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/10 px-3 py-1 text-[#A78BFA]">
                Relay transport (BLE stand-in)
              </span>
            </div>
            <div className="mt-5 flex flex-wrap gap-3 text-sm">
              <Link href="/docs" className="text-[#2DD4BF] hover:underline">
                Read Project Documentation →
              </Link>
              <a
                href="https://github.com/Ansika-Singh/taptrust"
                target="_blank"
                rel="noreferrer"
                className="text-[#93A3BF] hover:text-[#E8EEF9] hover:underline"
              >
                GitHub Repository →
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
