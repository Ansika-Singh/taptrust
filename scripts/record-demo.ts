import { chromium, type Page } from "@playwright/test";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Complete End-to-End TapTrust Demo Video Recorder
 *
 * Records EVERY single feature side-by-side:
 *   - Left:  1536x864 desktop (Landing, Owner Console, Reader Sim, Audit, Revenue, Verifier, Docs)
 *   - Right: 390x844 mobile (Wallet PWA onboarding, credential card, grants, consent, history)
 * Output:
 *   - demo/taptrust-demo.mp4 (H.264, 30fps, side-by-side)
 *   - demo/taptrust-demo.srt (timed captions)
 *   - docs/screenshots/*.png (high-res screenshots)
 */

const useLocal = process.argv.includes("--local");
const BASE_URL = useLocal
  ? "http://127.0.0.1:3000"
  : process.env.DEMO_URL || "https://taptrust-wine.vercel.app";

interface CaptionEntry {
  startMs: number;
  endMs: number;
  text: string;
}

function fmtSrtTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const rem = ms % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(rem, 3)}`;
}

async function setCaption(page: Page, text: string) {
  await page.evaluate((msg) => {
    let bar = document.getElementById("tt-demo-caption");
    if (!msg) {
      bar?.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "tt-demo-caption";
      Object.assign(bar.style, {
        position: "fixed",
        bottom: "18px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: "999999",
        maxWidth: "88%",
        padding: "11px 22px",
        borderRadius: "12px",
        background: "rgba(20,22,25,0.95)",
        border: "1px solid #0F5132",
        color: "#FFFFFF",
        fontFamily: "Inter, Segoe UI, sans-serif",
        fontSize: "19px",
        fontWeight: "600",
        letterSpacing: "-0.01em",
        textAlign: "center",
        boxShadow: "0 10px 32px rgba(0,0,0,0.45)",
        pointerEvents: "none",
      });
      document.body.appendChild(bar);
    }
    bar.textContent = msg;
  }, text);
}

async function smoothScrollTo(page: Page, y: number, steps = 10, delayMs = 70) {
  const startY = await page.evaluate(() => window.scrollY);
  for (let i = 1; i <= steps; i++) {
    const next = startY + ((y - startY) * i) / steps;
    await page.evaluate((pos) => window.scrollTo(0, pos), next);
    await page.waitForTimeout(delayMs);
  }
}

async function unlockIfPrompted(page: Page) {
  const unlockBtn = page.getByRole("button", { name: /^Unlock$/i });
  if (await unlockBtn.isVisible({ timeout: 1200 }).catch(() => false)) {
    await page.locator('input[type="password"]').fill("1234");
    await unlockBtn.click();
    await page.waitForTimeout(400);
  }
}

async function onboardPersona(page: Page, persona: "Aarav Rao" | "Meera Nair" | "Kabir Shah") {
  await page.goto(`${BASE_URL}/wallet/onboard`);
  const pinInput = page.locator("#onboard-pin");
  if (await pinInput.isVisible({ timeout: 1500 }).catch(() => false)) {
    await pinInput.fill("1234");
    await page.getByRole("button", { name: /Create Encrypted Keypair|Unlock & Continue/i }).click();
    await page.waitForTimeout(500);
  }
  await page.getByRole("button", { name: new RegExp(persona, "i") }).click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: /Verify XMLDSig & Issue Credential/i }).click();
  await page.waitForSelector("text=Signature Verified!");
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: /Go to Wallet/i }).click();
  await page.waitForSelector(`text=${persona}`);
}

async function presentPass(walletPage: Page, code: string, pauseOnConsentMs = 0) {
  await walletPage.goto(`${BASE_URL}/wallet/present?code=${code}`);
  await unlockIfPrompted(walletPage);
  await walletPage.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
  await walletPage.waitForSelector("text=This device WILL learn:");
  if (pauseOnConsentMs > 0) {
    await walletPage.waitForTimeout(pauseOnConsentMs);
  }
  await walletPage.getByRole("button", { name: /Approve & Send/i }).click();
  await walletPage.waitForSelector("text=Pass Submitted!");
}

async function main() {
  const demoDir = path.resolve(process.cwd(), "demo");
  const rawDir = path.join(demoDir, "raw");
  const shotDir = path.resolve(process.cwd(), "docs/screenshots");
  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(shotDir, { recursive: true });

  console.log(`Recording COMPLETE TapTrust demo against: ${BASE_URL}`);
  let localServer: ChildProcess | null = null;
  if (useLocal) {
    let healthy = false;
    try {
      const r = await fetch(`${BASE_URL}/api/health`);
      healthy = r.ok;
    } catch {
      healthy = false;
    }
    if (!healthy) {
      console.log("Starting local production server...");
      localServer = spawn("pnpm", ["--filter", "@taptrust/web", "start"], {
        shell: true,
        stdio: "ignore",
      });
      for (let i = 0; i < 40; i++) {
        try {
          const r = await fetch(`${BASE_URL}/api/health`);
          if (r.ok) {
            healthy = true;
            break;
          }
        } catch {
          // wait
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      if (!healthy) throw new Error("Local server failed to start on port 3000.");
    }
  }

  const browser = await chromium.launch({ headless: true, slowMo: 60 });
  const t0 = Date.now();
  const captions: CaptionEntry[] = [];
  let activeStart = 0;
  let activeText = "";

  const recordCaption = (text: string) => {
    const now = Date.now() - t0;
    if (activeText) {
      captions.push({ startMs: activeStart, endMs: Math.max(now, activeStart + 1000), text: activeText });
    }
    activeText = text;
    activeStart = now;
  };

  const desktopCtx = await browser.newContext({
    viewport: { width: 1536, height: 864 },
    recordVideo: { dir: rawDir, size: { width: 1536, height: 864 } },
  });
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    recordVideo: { dir: rawDir, size: { width: 390, height: 844 } },
  });

  const desktop = await desktopCtx.newPage();
  const mobile = await mobileCtx.newPage();

  const say = async (text: string, pauseMs = 3000) => {
    recordCaption(text);
    await setCaption(desktop, text).catch(() => {});
    await desktop.waitForTimeout(pauseMs);
  };

  try {
    // ── SCENE 1: FULL LANDING PAGE TOUR (TOP TO BOTTOM) ──
    await desktop.goto(`${BASE_URL}/`);
    await mobile.goto(`${BASE_URL}/wallet`);
    await desktop.waitForTimeout(600);
    await desktop.screenshot({ path: path.join(shotDir, "01-landing.png") });
    await say("Welcome to TapTrust — consent-first identity for smart physical access.", 3800);

    const maxScroll = await desktop.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    );
    await smoothScrollTo(desktop, Math.round(maxScroll * 0.24), 10, 60);
    await say("The problem vs TapTrust: prove a claim without photocopying your ID.", 3400);

    await smoothScrollTo(desktop, Math.round(maxScroll * 0.48), 10, 60);
    await say("Three simple steps: verify once, consent before tapping, verify offline.", 3400);

    await smoothScrollTo(desktop, Math.round(maxScroll * 0.72), 10, 60);
    await say("Four seeded live scenarios: Hostel Gate, Smart Locker, EV Charger, Lab Kit.", 3400);

    await smoothScrollTo(desktop, maxScroll, 12, 60);
    await say("Security architecture, honest prototype disclosures, and required disclaimer.", 3400);

    // ── SCENE 2: OWNER CONSOLE LOGIN, DEVICES & DEVICE CONFIG ──
    await desktop.goto(`${BASE_URL}/owner`);
    await say("Owner Console: passcode login with HMAC-signed HttpOnly session cookie.", 2200);
    await desktop.locator("#owner-passcode").fill(process.env.OWNER_PASSCODE || "demo1234");
    await desktop.getByRole("button", { name: /Sign in as Owner/i }).click();
    await desktop.waitForURL(/\/owner\/devices/);
    await desktop.waitForTimeout(500);
    await desktop.screenshot({ path: path.join(shotDir, "02-owner-devices.png") });
    await say("Owner Devices: live stats, policy versions, and pairing codes for all 4 readers.", 3500);

    await desktop.goto(`${BASE_URL}/owner/devices/dev_hostel_gate`);
    await desktop.waitForSelector("text=Access Policy");
    await say("Policy editor for Hostel Gate A: 18+ AND hostel-a grant, plus remote commands.", 3600);

    // ── SCENE 3: SIMULATED READERS OVERVIEW & PAIRING ──
    await desktop.goto(`${BASE_URL}/sim`);
    await desktop.waitForSelector("text=Simulated Edge Readers");
    await say("Simulated Edge Readers: browser simulator running the same core verifyPass() as ESP32.", 3200);

    await desktop.goto(`${BASE_URL}/sim/reader/dev_hostel_gate`);
    const pairBtn = desktop.getByRole("button", { name: /Pair Reader/i });
    if (await pairBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await desktop.locator("#pair-code").fill("GATEA001");
      await pairBtn.click();
    }
    await desktop.waitForSelector('[data-testid="relay-code-display"]');
    await desktop.waitForTimeout(1200);
    await say("Hostel Gate A paired! Live relay code and QR challenge generated.", 3200);

    // ── SCENE 4: MOBILE WALLET ONBOARDING (AARAV RAO) ──
    await say("Wallet PWA: set PIN, encrypt Ed25519 keypair in IndexedDB, import Aarav's e-KYC.", 1500);
    await onboardPersona(mobile, "Aarav Rao");
    await mobile.screenshot({ path: path.join(shotDir, "03-wallet-home.png") });
    await say("XMLDSig verified! Only derived claims stored — Aadhaar number never kept.", 3600);

    // ── SCENE 5: OWNER INVITES & WALLET ACCEPTS GRANT ──
    await desktop.goto(`${BASE_URL}/owner/members`);
    await desktop.waitForSelector("text=Create Invite Link");
    await mobile.goto(`${BASE_URL}/wallet/join?token=INV-HOSTEL-DEMO`);
    await unlockIfPrompted(mobile);
    await mobile.getByRole("button", { name: /Accept & Store Grant/i }).click();
    await mobile.waitForSelector("text=Grant Received!");
    await say("Owner invite accepted — Aarav receives a signed hostel-a access grant.", 3400);
    await mobile.getByRole("button", { name: /Go to Wallet/i }).click();
    await mobile.waitForTimeout(800);

    // ── SCENE 6: CONSENT SCREEN & GRANTED (AARAV) ──
    await desktop.goto(`${BASE_URL}/sim/reader/dev_hostel_gate`);
    await desktop.waitForSelector('[data-testid="relay-code-display"]');
    await desktop.waitForTimeout(800);
    const code1 = (await desktop.getByTestId("relay-code-display").innerText()).trim();
    await mobile.goto(`${BASE_URL}/wallet/present?code=${code1}`);
    await unlockIfPrompted(mobile);
    await mobile.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
    await mobile.waitForSelector("text=This device WILL learn:");
    await mobile.screenshot({ path: path.join(shotDir, "04-wallet-consent.png") });
    await say("Consent screen: clearly shows what the door WILL learn and will NOT learn.", 4200);
    await mobile.getByRole("button", { name: /Approve & Send/i }).click();
    await desktop.waitForSelector('[data-testid="reader-result"]');
    await desktop.waitForSelector("text=GRANTED");
    await desktop.screenshot({ path: path.join(shotDir, "05-reader-granted.png") });
    await say("GRANTED (OK) — door unlocks offline with zero personal identity revealed!", 3800);

    // ── SCENE 7: MEERA (17) DENIED ERR_CLAIM_FAIL ──
    await onboardPersona(mobile, "Meera Nair");
    const code2 = (await desktop.getByTestId("relay-code-display").innerText()).trim();
    await presentPass(mobile, code2, 1200);
    await desktop.waitForSelector("text=ERR_CLAIM_FAIL");
    await say("Meera (17) -> DENIED (ERR_CLAIM_FAIL): ageOver18 requirement not met.", 3800);

    // ── SCENE 8: KABIR (ADULT, NO GRANT) DENIED ERR_GRANT_MISSING ──
    const kabirCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const kabirPage = await kabirCtx.newPage();
    await onboardPersona(kabirPage, "Kabir Shah");
    const code3 = (await desktop.getByTestId("relay-code-display").innerText()).trim();
    await presentPass(kabirPage, code3, 800);
    await desktop.waitForSelector("text=ERR_GRANT_MISSING");
    await say("Kabir (24, no grant) -> DENIED (ERR_GRANT_MISSING): missing hostel-a grant.", 3800);
    await kabirCtx.close();

    // ── SCENE 9: INSTANT REVOCATION (ERR_REVOKED) ──
    await onboardPersona(mobile, "Aarav Rao");
    const ownerTab = await desktopCtx.newPage();
    await ownerTab.goto(`${BASE_URL}/owner/members`);
    await ownerTab.waitForSelector("text=Issued Grants");
    const revokeBtn = ownerTab.getByRole("button", { name: /Revoke/i }).first();
    if (await revokeBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await revokeBtn.click();
      await ownerTab.waitForSelector("text=Grant revoked!");
      await desktop.waitForTimeout(1000);
    }
    await ownerTab.close();
    await desktop.getByRole("button", { name: /Refresh Policy/i }).click();
    await desktop.waitForSelector("text=Policy refreshed");
    const code4 = (await desktop.getByTestId("relay-code-display").innerText()).trim();
    await presentPass(mobile, code4, 800);
    await desktop.waitForSelector("text=ERR_REVOKED");
    await say("Owner revoked Aarav's grant -> reader refreshes -> DENIED (ERR_REVOKED)!", 4000);

    // ── SCENE 10: OFFLINE MODE & SYNC ──
    await desktop.getByRole("button", { name: /Simulate Network Loss/i }).click();
    await desktop.waitForSelector("text=Network loss simulated");
    await say("Offline mode: reader verifies from cached policy while network is disconnected.", 3400);
    await desktop.getByRole("button", { name: /Restore Network/i }).click();
    await desktop.waitForSelector("text=Network restored");
    await say("Network restored: queued hash-chained events sync automatically.", 3200);

    // ── SCENE 11: WALLET CONSENT HISTORY ──
    await mobile.goto(`${BASE_URL}/wallet/history`);
    await mobile.waitForSelector("text=Consent & Access History");
    await say("Wallet History: holder sees local receipts of every claim shared vs withheld.", 3200);

    // ── SCENE 12: SMART LOCKER METERING + MOCK UPI + SIGNED RECEIPT ──
    await desktop.goto(`${BASE_URL}/sim/reader/dev_locker_07`);
    const lockPair = desktop.getByRole("button", { name: /Pair Reader/i });
    if (await lockPair.isVisible({ timeout: 2000 }).catch(() => false)) {
      await desktop.locator("#pair-code").fill("LOCKR007");
      await lockPair.click();
    }
    await desktop.waitForSelector('[data-testid="relay-code-display"]');
    await desktop.waitForTimeout(900);
    const lockCode = (await desktop.getByTestId("relay-code-display").innerText()).trim();
    await presentPass(mobile, lockCode, 800);
    await desktop.waitForSelector("text=GRANTED");
    await desktop.waitForSelector("text=Metered Session:");
    await say("Smart Locker 07: metered session starts automatically at ₹2/min (min ₹5).", 3400);
    await desktop.getByRole("button", { name: /End Session & Bill/i }).click();
    await desktop.waitForSelector("text=MOCK PAYMENT");
    await desktop.screenshot({ path: path.join(shotDir, "06-mock-upi-payment.png") });
    await say("Mock UPI payment (no real money moves) with QR code for taptrust@mock.", 3600);
    await desktop.getByRole("button", { name: /Simulate Successful Payment/i }).click();
    await desktop.waitForSelector("text=Signed Receipt Issued");
    await say("Payment confirmed -> server-signed ttr1 receipt issued and hash logged!", 3500);

    // ── SCENE 13: OWNER REVENUE DASHBOARD ──
    await desktop.goto(`${BASE_URL}/owner/revenue`);
    await desktop.waitForSelector("text=Session Ledger");
    await say("Owner Revenue: integer-paise totals, closed sessions, and payment references.", 3500);

    // ── SCENE 14: OWNER AUDIT, LIVE ANCHORING, MERKLE PROOF & TAMPERING ──
    await desktop.goto(`${BASE_URL}/owner/audit`);
    await desktop.waitForSelector('[data-testid="audit-proof-status"]');
    const anchorBtn = desktop.getByRole("button", { name: /Anchor Now/i }).first();
    if (await anchorBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await anchorBtn.click();
      await desktop.waitForSelector("text=Anchored");
      await desktop.waitForTimeout(1000);
    }
    await desktop.screenshot({ path: path.join(shotDir, "07-audit-verified.png") });
    await say("Audit & Proofs: batch anchored to Merkle root — inclusion proof VERIFIED ✔.", 3800);
    await desktop.getByLabel(/Simulate tampering/i).check();
    await desktop.waitForSelector("text=TAMPER DETECTED");
    await desktop.screenshot({ path: path.join(shotDir, "08-audit-tampered.png") });
    await say("Simulate tampering -> verification instantly catches TAMPER DETECTED ✘!", 3800);
    await smoothScrollTo(desktop, 600, 8, 60);
    await say("Every log row stores only an unlinkable per-device pseudonym — zero PII.", 3000);

    // ── SCENE 15: PUBLIC VERIFIER, DOCS & CLOSING ──
    await desktop.goto(`${BASE_URL}/verify`);
    await desktop.getByRole("button", { name: /Load Sample Proof/i }).click();
    await desktop.getByRole("button", { name: /Verify Inclusion Proof/i }).click();
    await desktop.waitForSelector("text=VALID PROOF");
    await say("Public Verifier: anyone can verify Merkle inclusion proofs 100% client-side.", 3600);

    await desktop.goto(`${BASE_URL}/docs`);
    await desktop.waitForSelector("text=Project Documentation");
    await smoothScrollTo(desktop, 420, 8, 60);
    await say("Full documentation, API reference, threat model, and ESP32 firmware included.", 3400);

    await desktop.goto(`${BASE_URL}/`);
    await mobile.goto(`${BASE_URL}/wallet`);
    await say("TapTrust · Team Dreamers (Ansika Singh, Bishnu Kumar Sardar) · CIT Bengaluru.", 4200);
    recordCaption("");
  } finally {
    const desktopVideo = await desktop.video()?.path();
    const mobileVideo = await mobile.video()?.path();
    await desktopCtx.close();
    await mobileCtx.close();
    await browser.close();
    if (localServer) {
      try {
        localServer.kill("SIGTERM");
        if (process.platform === "win32" && localServer.pid) {
          execSync(`taskkill /pid ${localServer.pid} /T /F`, { stdio: "ignore" });
        }
      } catch {
        // ignore
      }
    }

    const srt = captions
      .map((c, i) => `${i + 1}\n${fmtSrtTime(c.startMs)} --> ${fmtSrtTime(c.endMs)}\n${c.text}\n`)
      .join("\n");
    const srtPath = path.join(demoDir, "taptrust-demo.srt");
    fs.writeFileSync(srtPath, srt);
    console.log(`Wrote captions: ${srtPath}`);

    const outMp4 = path.join(demoDir, "taptrust-demo.mp4");
    if (desktopVideo && mobileVideo) {
      execSync(
        `ffmpeg -y -i "${desktopVideo}" -i "${mobileVideo}" -filter_complex "[0:v]scale=1280:720[l];[1:v]scale=390:720:force_original_aspect_ratio=decrease,pad=400:720:(ow-iw)/2:(oh-ih)/2:color=#141619[r];[l][r]hstack=inputs=2[v]" -map "[v]" -c:v libx264 -pix_fmt yuv420p -r 30 -movflags +faststart "${outMp4}"`,
        { stdio: "inherit" },
      );
      console.log(`Composed video: ${outMp4} (${(fs.statSync(outMp4).size / 1024 / 1024).toFixed(2)} MB)`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
