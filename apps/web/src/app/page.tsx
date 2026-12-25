import Link from "next/link";
import {
  ArrowRight,
  Check,
  QrCode,
  ScanFace,
  ShieldCheck,
  Upload,
  Wallet,
  Search,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";

export const dynamic = "force-dynamic";

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />

      <main className="flex-1">
        {/* Hero */}
        <section className="tt-subtle-grid border-b border-[#DFDDD4]">
          <div className="tt-container grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C8C5B9] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151]">
                <span className="h-2 w-2 rounded-full bg-[#0F5132]" />
                Simple Identity Wallet · Image Upload · 18+ &amp; Face Verify
              </div>

              <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight text-[#141619] sm:text-5xl lg:text-[3.4rem]">
                Upload once.{" "}
                <span className="text-[#0F5132]">Never re-upload</span> again.
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#4A5160] sm:text-lg">
                Returning to the same hotel? Search your saved <strong>user name</strong> — confirm
                your <strong>face first</strong>, then unlock a one-time{" "}
                <strong>18+ QR code &amp; code</strong>. Your document image, DOB, and ID number
                stay completely secret and safe.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/upload" className="tt-btn-primary px-6 py-3 text-base">
                  <Upload className="h-4.5 w-4.5" />
                  1. Upload Document
                </Link>
                <Link href="/wallet" className="tt-btn-dark px-6 py-3 text-base">
                  <Wallet className="h-4.5 w-4.5" />
                  2. Open Wallet
                </Link>
                <Link href="/verify" className="tt-btn-secondary px-6 py-3 text-base">
                  <ScanFace className="h-4.5 w-4.5" />
                  3. Verify 18+ &amp; Face
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#525866]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#0F5132]" /> Image upload (JPG / PNG / WebP)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#0F5132]" /> Search by user name
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#0F5132]" /> No extra hardware needed
                </span>
              </div>
            </div>

            {/* Clean Visual Preview */}
            <div className="lg:col-span-5">
              <div className="tt-card-elevated p-6 sm:p-7">
                <div className="flex items-center justify-between border-b border-[#ECEAE3] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F3EE] text-[#0F5132]">
                      <ShieldCheck className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-[#141619]">Quick Workflow</div>
                      <div className="text-xs text-[#6C7382]">Works completely in your browser</div>
                    </div>
                  </div>
                  <span className="rounded-full border border-[#EBD194] bg-[#FFF8E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A4B08]">
                    SAMPLE DATA
                  </span>
                </div>

                <div className="mt-5 space-y-3.5">
                  <Link
                    href="/upload"
                    className="flex items-center justify-between rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-4 transition hover:border-[#0F5132]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0F5132] ring-1 ring-[#DFDDD4]">
                        <Upload className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-[#141619]">
                          Upload ID Card Image
                        </div>
                        <div className="text-xs text-[#6C7382]">
                          Crop face photo, enter name &amp; DOB
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#8B919D]" />
                  </Link>

                  <Link
                    href="/wallet"
                    className="flex items-center justify-between rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-4 transition hover:border-[#0F5132]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0F5132] ring-1 ring-[#DFDDD4]">
                        <QrCode className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-[#141619]">
                          Search Name &amp; Get QR Code
                        </div>
                        <div className="text-xs text-[#6C7382]">
                          Generates 18+ scanner QR &amp; 6-char code
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#8B919D]" />
                  </Link>

                  <Link
                    href="/verify"
                    className="flex items-center justify-between rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-4 transition hover:border-[#0F5132]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0F5132] ring-1 ring-[#DFDDD4]">
                        <ScanFace className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-[#141619]">
                          Verify 18+ &amp; Match Face
                        </div>
                        <div className="text-xs text-[#6C7382]">
                          Compare live selfie with saved ID photo
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#8B919D]" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Simple 3 Steps */}
        <section className="tt-container py-14 sm:py-18">
          <div className="max-w-xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
              How it works
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#141619] sm:text-3xl">
              Three simple steps — nothing complicated.
            </h2>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              {
                step: "Step 1",
                icon: Upload,
                title: "Upload Document Image",
                desc: "Upload a photo of your Aadhaar or ID card. Select the face photo area on the image, add your name and date of birth, and click Save Record.",
                href: "/upload",
                cta: "Go to Upload",
              },
              {
                step: "Step 2",
                icon: Search,
                title: "Search Name in Wallet",
                desc: "Open Wallet and type the saved user name. Select the record to instantly generate a scannable QR code and 6-character code proving 18+ status.",
                href: "/wallet",
                cta: "Open Wallet",
              },
              {
                step: "Step 3",
                icon: ScanFace,
                title: "Verify 18+ & Face Match",
                desc: "Search the saved name, enter the code, or scan the QR. Check 18+ status and verify the live camera selfie against the photo from the saved document.",
                href: "/verify",
                cta: "Open Verify",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="tt-card flex flex-col justify-between p-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F3EE] text-[#0F5132]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6C7382]">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-[#141619]">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4A5160]">{item.desc}</p>
                  </div>
                  <div className="mt-5">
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
      </main>
    </div>
  );
}
