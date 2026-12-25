import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  EyeOff,
  Lock,
  QrCode,
  ScanFace,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";

export const dynamic = "force-dynamic";

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />

      <main className="flex-1">
        {/* HERO — Dark privacy-artwork background with high-contrast text */}
        <section className="relative overflow-hidden border-b border-[#2D323B] bg-black">
          <img
            src="/taptrust-hero-bg.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-contain object-center opacity-85 brightness-125 contrast-110"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/72 via-black/48 to-black/35"
          />
          <div className="tt-container relative z-10 grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:py-24">
            {/* Left Copy */}
            <div className="lg:col-span-6 xl:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/45 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-xs">
                <span className="h-2 w-2 rounded-full bg-[#4ADE80]" />
                Privacy-First Verification · Face &amp; QR Only
              </div>

              <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] sm:text-5xl xl:text-[3.5rem]">
                Verify your age.{" "}
                <span className="text-[#4ADE80]">Keep your ID private.</span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#F3F4F6] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] sm:text-lg">
                Upload your ID card <strong className="text-white">once</strong> — never re-upload it again. Whenever you
                return, only your <strong className="text-white">face</strong> or a <strong className="text-white">5-minute QR code</strong>{" "}
                confirms whether you are <strong className="text-white">18+</strong>. Your ID photo, date of birth, exact
                age, and document number stay sealed and hidden.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/upload" className="tt-btn-primary px-6 py-3 text-base">
                  <Upload className="h-4.5 w-4.5" />
                  Upload ID Once
                  <ArrowRight className="h-4.5 w-4.5" />
                </Link>
                <Link
                  href="/wallet"
                  className="inline-flex items-center justify-center gap-2 rounded-[10px] border border-white/30 bg-white px-6 py-3 text-base font-semibold text-[#141619] transition hover:bg-[#ECEAE3]"
                >
                  <Wallet className="h-4.5 w-4.5" />
                  Open Wallet
                </Link>
                <Link
                  href="/verify"
                  className="inline-flex items-center justify-center gap-2 rounded-[10px] border border-white/30 bg-white/10 px-5 py-3 text-base font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
                >
                  <ScanFace className="h-4.5 w-4.5" />
                  Verify Face or QR
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm text-[#E5E7EB]">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Check className="h-4 w-4 text-[#4ADE80]" /> Simple image upload
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Check className="h-4 w-4 text-[#4ADE80]" /> In-browser face match
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Check className="h-4 w-4 text-[#4ADE80]" /> Phone-scannable QR
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Check className="h-4 w-4 text-[#4ADE80]" /> Delete anytime
                </span>
              </div>
            </div>

            {/* Right — Realistic Privacy Boundary Card */}
            <div className="lg:col-span-6 xl:col-span-5">
              <div className="tt-card-elevated mx-auto max-w-lg overflow-hidden lg:max-w-none">
                {/* Card Header */}
                <div className="flex items-center justify-between border-b border-[#ECEAE3] bg-[#F9F8F5] px-5 py-4 sm:px-6">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F5132] text-white">
                      <ShieldCheck className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-[#141619]">Private Check-In Pass</div>
                      <div className="text-xs text-[#6C7382]">Example desk verification view</div>
                    </div>
                  </div>
                  <span className="shrink-0 whitespace-nowrap rounded-full border border-[#EBD194] bg-[#FFF8E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A4B08]">
                    SAMPLE DATA
                  </span>
                </div>

                {/* Status Strip */}
                <div className="px-5 pt-5 sm:px-6">
                  <div className="flex items-center justify-between rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0F5132]" />
                      <div>
                        <div className="text-sm font-bold text-[#0F5132]">18+ Verified</div>
                        <div className="text-xs text-[#2B5941]">
                          Face confirmed · Returning guest
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#0F5132] ring-1 ring-[#B8D9C8]">
                      4:32 left
                    </span>
                  </div>
                </div>

                {/* Two-column Shared vs Sealed */}
                <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
                  <div className="rounded-xl border border-[#B8D9C8] bg-[#FCFDFC] p-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5132]">
                      <Check className="h-3.5 w-3.5" /> Shown to desk
                    </div>
                    <ul className="mt-3 space-y-2 text-xs font-medium text-[#141619]">
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#0F5132]" />
                        Age 18+ status (Yes / No)
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#0F5132]" />
                        Face check result
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#0F5132]" />
                        5-min QR &amp; 6-char code
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#0F5132]" />
                        Returning visit count
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#DFDDD4] bg-[#F4F3EF] p-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#525866]">
                      <Lock className="h-3.5 w-3.5" /> Sealed &amp; hidden
                    </div>
                    <ul className="mt-3 space-y-2 text-xs text-[#525866]">
                      <li className="flex items-center gap-2">
                        <X className="h-3.5 w-3.5 shrink-0 text-[#991B1B]" />
                        Full ID card image
                      </li>
                      <li className="flex items-center gap-2">
                        <X className="h-3.5 w-3.5 shrink-0 text-[#991B1B]" />
                        Date of birth
                      </li>
                      <li className="flex items-center gap-2">
                        <X className="h-3.5 w-3.5 shrink-0 text-[#991B1B]" />
                        Exact age
                      </li>
                      <li className="flex items-center gap-2">
                        <X className="h-3.5 w-3.5 shrink-0 text-[#991B1B]" />
                        Document last 4 digits
                      </li>
                    </ul>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEAE3] bg-[#F9F8F5] px-5 py-3 text-xs text-[#525866] sm:px-6">
                  <span className="inline-flex items-center gap-1.5">
                    <EyeOff className="h-3.5 w-3.5 text-[#0F5132]" />
                    Zero document exposure
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#141619]">
                    <Trash2 className="h-3.5 w-3.5 text-[#6C7382]" />
                    One-click delete
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* QUIET CAPABILITY STRIP */}
        <section className="border-b border-[#DFDDD4] bg-white">
          <div className="tt-container flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 text-sm font-medium text-[#525866]">
            <span>JPG / PNG / WebP ID upload</span>
            <span className="hidden h-4 w-px bg-[#DFDDD4] sm:inline-block" />
            <span>128-d neural face embeddings</span>
            <span className="hidden h-4 w-px bg-[#DFDDD4] sm:inline-block" />
            <span>Cross-age portrait matching</span>
            <span className="hidden h-4 w-px bg-[#DFDDD4] sm:inline-block" />
            <span>5-minute expiring QR pass</span>
            <span className="hidden h-4 w-px bg-[#DFDDD4] sm:inline-block" />
            <span>Built for 1,000+ returning guests</span>
          </div>
        </section>

        {/* HOW IT WORKS — 3 Simple Steps */}
        <section className="tt-container py-16 lg:py-22">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
              How it works
            </div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl">
              Three simple steps. Never re-upload your ID.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#4A5160]">
              Built to feel effortless for first-time guests, returning visitors, and front desks —
              without exposing sensitive ID documents.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                step: "01",
                icon: Upload,
                title: "Upload your ID once",
                desc: "Add a photo of your Aadhaar, PAN, Passport, Driving Licence, or Student ID. Crop the face portrait right on screen and enter your date of birth so 18+ eligibility is computed automatically — or try the built-in 18+ and Under-18 sample cards.",
                href: "/upload",
                cta: "Upload Document",
              },
              {
                step: "02",
                icon: Search,
                title: "Search name & unlock with your face",
                desc: "When you return, search your saved name in the Wallet — no document photo or ID details are loaded. Your QR code stays locked until a live selfie matches your saved portrait directly in the browser.",
                href: "/wallet",
                cta: "Open Wallet",
              },
              {
                step: "03",
                icon: QrCode,
                title: "Show your QR or verify face",
                desc: "Once unlocked, TapTrust generates a fresh 5-minute QR code and 6-character code. Scan with any phone camera for an automatic Send & Verify 18+ check, enter the code, or confirm face live at the desk.",
                href: "/verify",
                cta: "Open Verifier",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="tt-card flex flex-col justify-between p-7 transition hover:border-[#C8C5B9]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3EE] text-[#0F5132]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#8B919D]">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-[#141619]">{item.title}</h3>
                    <p className="mt-2.5 text-[15px] leading-relaxed text-[#4A5160]">{item.desc}</p>
                  </div>
                  <div className="mt-6 border-t border-[#ECEAE3] pt-4">
                    <Link
                      href={item.href}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F5132] hover:underline"
                    >
                      {item.cta} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* TWO WAYS TO DECIDE — Face OR QR */}
        <section className="border-y border-[#DFDDD4] bg-white py-16 lg:py-22">
          <div className="tt-container">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                Two private ways to verify
              </div>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl">
                Only your face or your QR decides.
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#4A5160]">
                No one needs to inspect your ID card photo, read your birth date, or write down
                your document number ever again.
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              {/* Face Card */}
              <div className="tt-card-muted flex flex-col justify-between p-7 sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F5132] ring-1 ring-[#DFDDD4]">
                      <ScanFace className="h-6 w-6" />
                    </span>
                    <span className="rounded-full border border-[#B8D9C8] bg-[#E8F3EE] px-3 py-1 text-xs font-semibold text-[#0F5132]">
                      Runs in your browser
                    </span>
                  </div>

                  <h3 className="mt-5 text-2xl font-bold tracking-tight text-[#141619]">
                    Face-first confirmation
                  </h3>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-[#4A5160]">
                    Your saved portrait unlocks your pass using <strong>128-d neural face
                    embeddings</strong> (ResNet-34 with 68-point facial landmark alignment). It is
                    tuned to tolerate real-world aging between older ID photos and today&apos;s live
                    selfie.
                  </p>

                  <ul className="mt-5 space-y-2.5 text-sm text-[#374151]">
                    <li className="flex items-start gap-2.5">
                      <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                      <span>Use your live webcam or upload a selfie right in the browser.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                      <span>
                        Match percentage is displayed <strong>only when verified</strong> —
                        otherwise it clearly shows <strong>Not Verified</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                      <span>
                        Comparison happens client-side; your live selfie is not uploaded to a
                        server.
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="mt-6">
                  <Link href="/wallet" className="tt-btn-secondary w-full sm:w-auto">
                    Try Face Check in Wallet <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              {/* QR Card */}
              <div className="tt-card-muted flex flex-col justify-between p-7 sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F5132] ring-1 ring-[#DFDDD4]">
                      <QrCode className="h-6 w-6" />
                    </span>
                    <span className="rounded-full border border-[#DFDDD4] bg-white px-3 py-1 text-xs font-semibold text-[#374151]">
                      5-minute expiry
                    </span>
                  </div>

                  <h3 className="mt-5 text-2xl font-bold tracking-tight text-[#141619]">
                    Scannable 18+ QR &amp; code
                  </h3>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-[#4A5160]">
                    Once your face matches, TapTrust creates a temporary{" "}
                    <strong>QR code and 6-character code</strong> that answers one simple question:
                    are you <strong>18+</strong>? Nothing extra is shared.
                  </p>

                  <ul className="mt-5 space-y-2.5 text-sm text-[#374151]">
                    <li className="flex items-start gap-2.5">
                      <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                      <span>
                        Scan with any phone camera to open the{" "}
                        <strong>Send &amp; Verify</strong> 18+ pass automatically.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                      <span>
                        Each code automatically expires in <strong>5 minutes</strong> and can be
                        refreshed anytime after check-in.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                      <span>
                        Desks see only <strong>18+ VERIFIED</strong>, <strong>UNDER 18</strong>, or{" "}
                        <strong>CODE EXPIRED</strong> — plus optional live face confirmation.
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="mt-6">
                  <Link href="/verify" className="tt-btn-secondary w-full sm:w-auto">
                    Try QR &amp; Code Verifier <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* DARK CONTRAST PRIVACY GUARANTEE BAND */}
        <section className="bg-[#141619] py-16 text-[#F4F3EF] lg:py-22">
          <div className="tt-container grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#86EFAC]">
                Privacy guarantee
              </div>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Everything about your ID is preserved and sealed.
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-[#A1A7B3]">
                Search, Wallet, and Verify APIs never return your document image, date of birth,
                exact age, or document number. Even the cropped face portrait is fetched only when
                you select a single record for comparison.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/upload"
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#141619] transition hover:bg-[#ECEAE3]"
                >
                  <Upload className="h-4 w-4" />
                  Upload ID Once
                </Link>
                <Link
                  href="/wallet"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#3E4451] bg-[#1E2228] px-5 py-2.5 text-sm font-semibold text-white transition hover:border-[#6B7280]"
                >
                  Manage or Delete
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              <div className="rounded-xl border border-[#2D323B] bg-[#1E2228] p-6">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#86EFAC]">
                  <CheckCircle2 className="h-4 w-4" />
                  Shared at check-in
                </div>
                <ul className="mt-4 space-y-3 text-sm text-[#E5E7EB]">
                  <li className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                    <span>18+ eligibility (yes or no only)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                    <span>One-time 5-minute QR &amp; 6-char code</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                    <span>Returning guest visit count</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                    <span>Verified / Not Verified face status</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-[#2D323B] bg-[#1E2228] p-6">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#FCD34D]">
                  <Lock className="h-4 w-4" />
                  Never exposed by APIs
                </div>
                <ul className="mt-4 space-y-3 text-sm text-[#D1D5DB]">
                  <li className="flex items-start gap-2.5">
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#9DA3AF]" />
                    <span>Full ID document image</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#9DA3AF]" />
                    <span>Date of birth</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#9DA3AF]" />
                    <span>Exact age in years</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#9DA3AF]" />
                    <span>Document last 4 digits</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#9DA3AF]" />
                    <span>Live selfie photo (stays in browser)</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* TRUST, CONTROL & HONEST NOTES */}
        <section className="tt-container py-16 lg:py-20">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="tt-card p-6 sm:p-7">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#991B1B] ring-1 ring-[#F3C4C4]">
                <Trash2 className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-[#141619]">You own your record</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5160]">
                Clear <strong>Delete Record</strong> buttons with confirmation appear on both the
                Upload and Wallet pages, so you can permanently remove your saved entry anytime.
              </p>
            </div>

            <div className="tt-card p-6 sm:p-7">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F3EE] text-[#0F5132] ring-1 ring-[#B8D9C8]">
                <Users className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-[#141619]">Ready for returning guests</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5160]">
                Indexed name search is built to scale cleanly for 1,000+ saved guests with returning
                visit badges — without ever loading document photos into search results.
              </p>
            </div>

            <div className="tt-card p-6 sm:p-7">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FFF8E6] text-[#8A4B08] ring-1 ring-[#EBD194]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-[#141619]">Honest prototype notice</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5160]">
                Demo cards are synthetic (marked <strong>SAMPLE DATA</strong>). Neural face checks
                run in your browser via <code>@vladmandic/face-api</code>. Not affiliated with UIDAI
                or the Government of India.
              </p>
            </div>
          </div>

          {/* Closing CTA */}
          <div className="mt-10 rounded-2xl border border-[#DFDDD4] bg-white p-7 sm:p-10">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-xl">
                <h2 className="text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl">
                  Ready to test it in under a minute?
                </h2>
                <p className="mt-2 text-[15px] text-[#4A5160]">
                  Use the built-in synthetic 18+ or Under-18 sample card — no real ID needed.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/upload" className="tt-btn-primary px-6 py-3">
                  <Upload className="h-4 w-4" />
                  Try Sample Upload
                </Link>
                <Link href="/verify" className="tt-btn-secondary px-5 py-3">
                  <ScanFace className="h-4 w-4" />
                  Open Verifier
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
