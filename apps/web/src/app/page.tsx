import Link from "next/link";
import {
  ArrowRight,
  Check,
  X,
  ShieldCheck,
  Smartphone,
  LayoutDashboard,
  Radio,
  Lock,
  WifiOff,
  FileCheck2,
  Fingerprint,
  DoorOpen,
  Zap,
  FlaskConical,
  ArrowUpRight,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { getServerConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function LandingPage() {
  const cfg = getServerConfig();

  const devices = [
    {
      id: "dev_hostel_gate",
      name: "Hostel Gate A",
      kind: "Door Access",
      icon: DoorOpen,
      policy: "Age 18+ and hostel-a grant",
      extra: "Window: 05:00 – 23:59 IST",
      code: "GATEA001",
    },
    {
      id: "dev_locker_07",
      name: "Smart Locker 07",
      kind: "Metered Locker",
      icon: Lock,
      policy: "Age 18+ only (no group required)",
      extra: "₹2 / minute · min ₹5",
      code: "LOCKR007",
    },
    {
      id: "dev_ev_02",
      name: "EV Charger 02",
      kind: "Metered Charging",
      icon: Zap,
      policy: "Age 18+ and lab-b grant",
      extra: "₹12 / kWh · min ₹20",
      code: "EVCHG002",
    },
    {
      id: "dev_lab_kit",
      name: "Makerspace Lab Kit",
      kind: "Restricted Equipment",
      icon: FlaskConical,
      policy: "Age 21+ and lab-b grant",
      extra: "Window: 08:00 – 21:00 IST",
      code: "LABKT001",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav chainMode={cfg.chainMode} />

      <main className="flex-1">
        {/* HERO — Full-width split layout */}
        <section className="tt-subtle-grid border-b border-[#DFDDD4]">
          <div className="tt-container grid items-center gap-12 py-14 sm:py-16 lg:grid-cols-12 lg:gap-10 lg:py-24">
            {/* Left Copy */}
            <div className="lg:col-span-6 xl:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C8C5B9] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151]">
                <span className="h-2 w-2 rounded-full bg-[#0F5132]" />
                Smart Access &amp; Authentication · Team Dreamers, CIT Bengaluru
              </div>

              <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight text-[#141619] sm:text-5xl xl:text-[3.75rem]">
                Prove a claim,{" "}
                <span className="text-[#0F5132]">never your identity.</span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#4A5160] sm:text-lg lg:text-[1.15rem]">
                TapTrust is a consent-first identity wallet for doors, lockers, and EV chargers.
                Prove you are <strong>18+ and a registered member</strong> to an ESP32-class reader
                offline — without handing over your name, photo, or ID number.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/wallet" className="tt-btn-primary px-6 py-3 text-base">
                  <Smartphone className="h-4.5 w-4.5" />
                  Open Wallet
                  <ArrowRight className="h-4.5 w-4.5" />
                </Link>
                <Link href="/sim" className="tt-btn-dark px-6 py-3 text-base">
                  <Radio className="h-4.5 w-4.5" />
                  Launch Reader
                </Link>
                <Link href="/owner" className="tt-btn-secondary px-5 py-3 text-base">
                  <LayoutDashboard className="h-4.5 w-4.5" />
                  Owner Console
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#525866]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#0F5132]" /> Zero PII stored on server
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#0F5132]" /> Works offline at the door
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#0F5132]" /> Tamper-evident audit logs
                </span>
              </div>
            </div>

            {/* Right Realistic Product Mockup */}
            <div className="lg:col-span-6 xl:col-span-5">
              <div className="relative mx-auto max-w-lg lg:max-w-none">
                {/* Dark Hardware Reader Frame */}
                <div className="tt-card-dark overflow-hidden p-5 sm:p-6 shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#2D323B] pb-3.5">
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-[#9DA3AF]">
                        Edge Reader · Hostel Gate A
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-[#6B7280]">
                        dev_hostel_gate · policy v7
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F5132]/30 px-3 py-1 text-xs font-semibold text-[#86EFAC] ring-1 ring-[#166534]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" />
                      GRANTED · OK
                    </span>
                  </div>

                  {/* Consent Summary Preview */}
                  <div className="mt-5 rounded-xl bg-white p-4 text-[#141619] sm:p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                        Phone Consent Prompt
                      </span>
                      <span className="rounded bg-[#FFF8E6] px-2 py-0.5 text-[10px] font-semibold text-[#8A4B08] border border-[#EBD194]">
                        SAMPLE DATA
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-[#B8D9C8] bg-[#E8F3EE] p-3">
                        <div className="text-[11px] font-semibold text-[#0F5132]">
                          Reader learns
                        </div>
                        <ul className="mt-2 space-y-1.5 text-xs font-medium text-[#141619]">
                          <li className="flex items-center gap-1.5">
                            <Check className="h-3.5 w-3.5 text-[#0F5132]" /> Age 18+ verified
                          </li>
                          <li className="flex items-center gap-1.5">
                            <Check className="h-3.5 w-3.5 text-[#0F5132]" /> Member: hostel-a
                          </li>
                        </ul>
                      </div>

                      <div className="rounded-lg border border-[#DFDDD4] bg-[#F4F3EF] p-3">
                        <div className="text-[11px] font-semibold text-[#525866]">
                          Kept private
                        </div>
                        <ul className="mt-2 space-y-1.5 text-xs text-[#525866]">
                          <li className="flex items-center gap-1.5">
                            <X className="h-3.5 w-3.5 text-[#991B1B]" /> Full name &amp; DOB
                          </li>
                          <li className="flex items-center gap-1.5">
                            <X className="h-3.5 w-3.5 text-[#991B1B]" /> ID number &amp; address
                          </li>
                        </ul>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#DFDDD4] pt-3 text-xs text-[#525866]">
                      <span>Pass TTL: 30s single-use</span>
                      <span className="font-mono text-[#141619]">Ed25519 · nonce-bound</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TRUST / TECH STRIP */}
        <section className="border-b border-[#DFDDD4] bg-white">
          <div className="tt-container flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-5 text-sm font-medium text-[#525866]">
            <span>Ed25519 signatures</span>
            <span className="hidden h-4 w-px bg-[#DFDDD4] sm:inline-block" />
            <span>RFC 8785 canonical JSON</span>
            <span className="hidden h-4 w-px bg-[#DFDDD4] sm:inline-block" />
            <span>Selective disclosure (SHA-256)</span>
            <span className="hidden h-4 w-px bg-[#DFDDD4] sm:inline-block" />
            <span>Offline-first ESP32 firmware</span>
            <span className="hidden h-4 w-px bg-[#DFDDD4] sm:inline-block" />
            <span>Solidity registry &amp; Merkle proofs</span>
          </div>
        </section>

        {/* PROBLEM vs SOLUTION */}
        <section className="tt-container py-16 lg:py-22">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
              Why TapTrust
            </div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl">
              Physical access shouldn&apos;t require photocopies of your ID.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <div className="tt-card p-7 sm:p-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#F3C4C4] bg-[#FEF2F2] px-3 py-1 text-xs font-semibold text-[#991B1B]">
                <X className="h-3.5 w-3.5" /> Today&apos;s access gates
              </div>
              <h3 className="mt-4 text-xl font-bold text-[#141619]">Over-sharing by default</h3>
              <ul className="mt-4 space-y-3 text-[15px] text-[#4A5160]">
                <li className="flex items-start gap-2.5">
                  <X className="mt-1 h-4 w-4 shrink-0 text-[#991B1B]" />
                  <span>Handing over full Aadhaar/ID cards just to prove you are over 18.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <X className="mt-1 h-4 w-4 shrink-0 text-[#991B1B]" />
                  <span>Paper registers and static QR codes that are trivial to copy or leak.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <X className="mt-1 h-4 w-4 shrink-0 text-[#991B1B]" />
                  <span>Cloud-only smart locks that stop opening when Wi-Fi drops.</span>
                </li>
              </ul>
            </div>

            <div className="tt-card border-[#B8D9C8] bg-[#FCFDFC] p-7 sm:p-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#B8D9C8] bg-[#E8F3EE] px-3 py-1 text-xs font-semibold text-[#0F5132]">
                <Check className="h-3.5 w-3.5" /> With TapTrust
              </div>
              <h3 className="mt-4 text-xl font-bold text-[#141619]">Consent &amp; proof only</h3>
              <ul className="mt-4 space-y-3 text-[15px] text-[#4A5160]">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#0F5132]" />
                  <span>Derived yes/no claims verified from signed e-KYC — original XML is discarded.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#0F5132]" />
                  <span>Every pass expires in 30 seconds, binds to a nonce, and blocks replay.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#0F5132]" />
                  <span>Readers verify offline from cached signed policy bundles and sync logs later.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section className="border-y border-[#DFDDD4] bg-white py-16 lg:py-22">
          <div className="tt-container">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                How it works
              </div>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl">
                Three steps from e-KYC to door unlock.
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                {
                  step: "01",
                  icon: Fingerprint,
                  title: "Verify once, keep minimal claims",
                  desc: "Import a signed Offline e-KYC XML document in your browser wallet. The issuer validates XMLDSig RSA-SHA256 in memory, issues salted selective-disclosure claims, and discards the XML immediately.",
                },
                {
                  step: "02",
                  icon: Smartphone,
                  title: "Approve only what is required",
                  desc: "At the reader, your wallet verifies the device's challenge signature first, then displays a plain-language consent screen showing what will and will not be disclosed before signing a 30-second pass.",
                },
                {
                  step: "03",
                  icon: ShieldCheck,
                  title: "Verify offline, anchor logs",
                  desc: "The edge reader checks signatures, revocation status, time window, and group grants offline. Events are hash-chained with an unlinkable per-device pseudonym and anchored into verifiable Merkle roots.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.step} className="tt-card-muted flex flex-col p-7">
                    <div className="flex items-center justify-between">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DFDDD4] bg-white text-[#0F5132]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#8B919D]">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-[#141619]">{item.title}</h3>
                    <p className="mt-2.5 text-[15px] leading-relaxed text-[#4A5160]">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* TRY THE DEMO — 4 SEEDED DEVICES */}
        <section className="tt-container py-16 lg:py-22">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                Live Prototype
              </div>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl">
                Test real access scenarios right now.
              </h2>
              <p className="mt-2 text-[15px] text-[#4A5160]">
                Owner passcode: <code className="rounded bg-white px-2 py-0.5 border border-[#DFDDD4] font-semibold text-[#141619]">demo1234</code> · Invite token: <code className="rounded bg-white px-2 py-0.5 border border-[#DFDDD4] font-semibold text-[#141619]">INV-HOSTEL-DEMO</code>
              </p>
            </div>
            <Link href="/sim" className="tt-btn-secondary self-start sm:self-auto">
              View All Readers <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {devices.map((d) => {
              const Icon = d.icon;
              return (
                <Link
                  key={d.id}
                  href={`/sim/reader/${d.id}`}
                  className="tt-card group flex flex-col justify-between p-6 transition hover:border-[#0F5132] hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F4F3EF] text-[#141619] transition group-hover:bg-[#E8F3EE] group-hover:text-[#0F5132]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-[#8B919D] transition group-hover:text-[#0F5132]" />
                    </div>
                    <div className="mt-4 text-xs font-medium uppercase tracking-wider text-[#6C7382]">
                      {d.kind}
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-[#141619]">{d.name}</h3>
                    <p className="mt-2 text-sm text-[#4A5160]">{d.policy}</p>
                    <p className="mt-1 text-xs text-[#6C7382]">{d.extra}</p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[#ECEAE3] pt-3.5 text-xs">
                    <span className="text-[#6C7382]">Pairing code</span>
                    <code className="font-semibold text-[#0F5132]">{d.code}</code>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* DARK CONTRAST ARCHITECTURE BAND */}
        <section className="bg-[#141619] py-16 text-[#F4F3EF] lg:py-22">
          <div className="tt-container">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#86EFAC]">
                  Built to be audited
                </div>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Same verification logic across TypeScript, browser, and ESP32.
                </h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/verify"
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#141619] transition hover:bg-[#ECEAE3]"
                >
                  <FileCheck2 className="h-4 w-4" /> Public Verifier
                </Link>
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#3E4451] bg-[#1E2228] px-5 py-2.5 text-sm font-semibold text-white transition hover:border-[#6B7280]"
                >
                  Read Documentation
                </Link>
              </div>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: Lock,
                  title: "Encrypted Local Keys",
                  desc: "Holder Ed25519 private key stays in IndexedDB encrypted via AES-GCM-256 with PBKDF2-SHA256 (600,000 iterations).",
                },
                {
                  icon: WifiOff,
                  title: "Offline Resilience",
                  desc: "Signed policy bundles carry trusted issuers and revocation snapshots with explicit max-age freshness checks.",
                },
                {
                  icon: ShieldCheck,
                  title: "Unlinkable Audit Logs",
                  desc: "Every access event records only a per-device pseudonym derived from SHA-256(holderPub || deviceId).",
                },
                {
                  icon: FileCheck2,
                  title: "Public Merkle Proofs",
                  desc: "Anyone can independently verify inclusion of an event hash against an anchored batch root client-side.",
                },
              ].map((p) => {
                const Icon = p.icon;
                return (
                  <div
                    key={p.title}
                    className="rounded-xl border border-[#2D323B] bg-[#1E2228] p-6"
                  >
                    <Icon className="h-5 w-5 text-[#86EFAC]" />
                    <h3 className="mt-4 text-base font-semibold text-white">{p.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#A1A7B3]">{p.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* HONEST DISCLOSURES */}
        <section className="tt-container py-14 lg:py-16">
          <div className="tt-card p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <h2 className="text-lg font-bold text-[#141619]">
                Transparent Prototype Disclosures
              </h2>
              <span className="text-xs font-medium text-[#6C7382]">
                Every simulated subsystem is explicitly labeled in the app.
              </span>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#DFDDD4] text-xs uppercase tracking-wider text-[#6C7382]">
                    <th className="py-2.5 pr-4 font-semibold">Component</th>
                    <th className="py-2.5 pr-4 font-semibold">Default Prototype Mode</th>
                    <th className="py-2.5 font-semibold">Upgrade Path</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEAE3] text-[#4A5160]">
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#141619]">Identity e-KYC</td>
                    <td className="py-3 pr-4">Synthetic demo RSA-2048 cert (labeled SAMPLE DATA)</td>
                    <td className="py-3">Set <code>UIDAI_CERT_PEM</code></td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#141619]">Blockchain Anchor</td>
                    <td className="py-3 pr-4">
                      {cfg.chainMode === "onchain"
                        ? "Polygon Amoy testnet (live)"
                        : "Hash-chained ledger table (Simulated chain)"}
                    </td>
                    <td className="py-3">Deploy <code>TapTrustRegistry.sol</code> on Amoy</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#141619]">UPI Payments</td>
                    <td className="py-3 pr-4">
                      {cfg.paymentProvider === "razorpay"
                        ? "Razorpay test mode"
                        : "Mock UPI sheet (MOCK PAYMENT, ₹0 moves)"}
                    </td>
                    <td className="py-3">Add <code>rzp_test_</code> keys</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#141619]">Edge Reader &amp; BLE</td>
                    <td className="py-3 pr-4">Browser simulator + 6-char relay stand-in</td>
                    <td className="py-3">Flash <code>firmware/taptrust-reader</code> to ESP32</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
