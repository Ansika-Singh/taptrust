import { chromium } from "@playwright/test";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Autonomous Demo Video Recorder (PART N)
 *
 * Records a Desktop context (1280x720) for Owner & Reader and a Mobile context (390x844)
 * for the Wallet, injects an on-screen Poppins caption bar, captures key screenshots
 * into docs/screenshots/, composes side-by-side MP4 via ffmpeg, and writes .srt captions.
 */

const useLocal = process.argv.includes("--local");
const BASE_URL = useLocal
  ? "http://127.0.0.1:3000"
  : process.env.DEMO_URL || "http://127.0.0.1:3000";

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

async function setCaption(page: import("@playwright/test").Page, text: string) {
  await page.evaluate((msg) => {
    let bar = document.getElementById("tt-demo-caption");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "tt-demo-caption";
      Object.assign(bar.style, {
        position: "fixed",
        bottom: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: "999999",
        maxWidth: "92%",
        padding: "10px 18px",
        borderRadius: "12px",
        background: "rgba(20,22,25,0.94)",
        border: "1px solid #0F5132",
        color: "#FFFFFF",
        fontFamily: "Inter, Segoe UI, sans-serif",
        fontSize: "18px",
        fontWeight: "600",
        textAlign: "center",
        boxShadow: "0 8px 30px rgba(0,0,0,0.6)",
        pointerEvents: "none",
      });
      document.body.appendChild(bar);
    }
    bar.textContent = msg;
  }, text);
}

async function unlockIfPrompted(page: import("@playwright/test").Page) {
  const unlockBtn = page.getByRole("button", { name: /^Unlock$/i });
  if (await unlockBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await page.locator('input[type="password"]').fill("1234");
    await unlockBtn.click();
  }
}

async function main() {
  const demoDir = path.resolve(process.cwd(), "demo");
  const rawDir = path.join(demoDir, "raw");
  const shotDir = path.resolve(process.cwd(), "docs/screenshots");
  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(shotDir, { recursive: true });

  console.log(`Recording TapTrust demo against: ${BASE_URL}`);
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
      console.log("Starting local production server for demo recording...");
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
          // retry
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      if (!healthy) throw new Error("Local server failed to start on port 3000.");
    }
  }
  const browser = await chromium.launch({ headless: true, slowMo: 80 });
  const t0 = Date.now();
  const captions: CaptionEntry[] = [];
  let activeCaptionStart = 0;
  let activeCaptionText = "";

  const pushCaption = (text: string) => {
    const now = Date.now() - t0;
    if (activeCaptionText) {
      captions.push({ startMs: activeCaptionStart, endMs: Math.max(now, activeCaptionStart + 1000), text: activeCaptionText });
    }
    activeCaptionText = text;
    activeCaptionStart = now;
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

  const say = async (text: string, pauseMs = 3500) => {
    pushCaption(text);
    // Keep caption overlay on the wide desktop viewport only so mobile wallet UI stays completely unobstructed
    await setCaption(desktop, text).catch(() => {});
    await desktop.waitForTimeout(pauseMs);
  };

  try {
    // 1. Landing Page
    await desktop.goto(`${BASE_URL}/`);
    await mobile.goto(`${BASE_URL}/wallet`);
    await desktop.screenshot({ path: path.join(shotDir, "01-landing.png") });
    await say("Gates ask for ID photocopies. TapTrust proves a claim, never your identity.", 5000);

    // 2. Owner Dashboard & Hostel Gate Policy
    await desktop.goto(`${BASE_URL}/owner`);
    await desktop.locator("#owner-passcode").fill(process.env.OWNER_PASSCODE || "demo1234");
    await desktop.getByRole("button", { name: /Sign in as Owner/i }).click();
    await desktop.waitForURL(/\/owner\/devices/);
    await desktop.screenshot({ path: path.join(shotDir, "02-owner-devices.png") });
    await say("Owner dashboard: Hostel Gate A requires age 18+ and group hostel-a.", 4500);

    // 3. Pair Simulated Reader
    await desktop.goto(`${BASE_URL}/sim/reader/dev_hostel_gate`);
    const pairBtn = desktop.getByRole("button", { name: /Pair Reader/i });
    if (await pairBtn.isVisible().catch(() => false)) {
      await desktop.locator("#pair-code").fill("GATEA001");
      await pairBtn.click();
    }
    await desktop.waitForTimeout(1500);
    await say("Simulated reader paired using one-time code GATEA001.", 4000);

    // 4. Mobile Wallet Onboarding (Aarav)
    await mobile.goto(`${BASE_URL}/wallet/onboard`);
    const pinInput = mobile.locator("#onboard-pin");
    if (await pinInput.isVisible().catch(() => false)) {
      await pinInput.fill("1234");
      await mobile.getByRole("button", { name: /Create Encrypted Keypair|Unlock & Continue/i }).click();
    }
    await mobile.getByRole("button", { name: /Aarav Rao/i }).click();
    await mobile.waitForTimeout(800);
    await say("Wallet imports sample e-KYC for Aarav — XMLDSig verified, Aadhaar number never stored.", 4500);
    await mobile.getByRole("button", { name: /Verify XMLDSig & Issue Credential/i }).click();
    await mobile.waitForSelector("text=Signature Verified!");
    await mobile.waitForTimeout(1500);
    await mobile.getByRole("button", { name: /Go to Wallet/i }).click();
    await mobile.screenshot({ path: path.join(shotDir, "03-wallet-home.png") });

    // 5. Accept Invite Grant
    await mobile.goto(`${BASE_URL}/wallet/join?token=INV-HOSTEL-DEMO`);
    await unlockIfPrompted(mobile);
    await mobile.getByRole("button", { name: /Accept & Store Grant/i }).click();
    await mobile.waitForSelector("text=Grant Received!");
    await say("Aarav accepts hostel-a invite and stores a signed access grant.", 3500);

    // 6. Present Pass + Consent Screen -> GRANTED
    const code1 = (await desktop.getByTestId("relay-code-display").innerText()).trim();
    await mobile.goto(`${BASE_URL}/wallet/present?code=${code1}`);
    await unlockIfPrompted(mobile);
    await mobile.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
    await mobile.waitForSelector("text=This device WILL learn:");
    await mobile.screenshot({ path: path.join(shotDir, "04-wallet-consent.png") });
    await say("Consent screen: shows exactly what will and will NOT be disclosed.", 5000);
    await mobile.getByRole("button", { name: /Approve & Send/i }).click();
    await desktop.waitForSelector("text=GRANTED");
    await desktop.screenshot({ path: path.join(shotDir, "05-reader-granted.png") });
    await say("GRANTED — Door unlocks offline with zero personal identity revealed!", 4500);

    // 7. Meera (17) -> DENIED ERR_CLAIM_FAIL
    await mobile.goto(`${BASE_URL}/wallet/onboard`);
    if (await mobile.locator("#onboard-pin").isVisible({ timeout: 1500 }).catch(() => false)) {
      await mobile.locator("#onboard-pin").fill("1234");
      await mobile.getByRole("button", { name: /Create Encrypted Keypair|Unlock & Continue/i }).click();
    }
    await mobile.getByRole("button", { name: /Meera Nair/i }).click();
    await mobile.waitForTimeout(500);
    await mobile.getByRole("button", { name: /Verify XMLDSig & Issue Credential/i }).click();
    await mobile.waitForSelector("text=Signature Verified!");
    await mobile.getByRole("button", { name: /Go to Wallet/i }).click();
    const code2 = (await desktop.getByTestId("relay-code-display").innerText()).trim();
    await mobile.goto(`${BASE_URL}/wallet/present?code=${code2}`);
    await unlockIfPrompted(mobile);
    await mobile.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
    await mobile.getByRole("button", { name: /Approve & Send/i }).click();
    await desktop.waitForSelector("text=ERR_CLAIM_FAIL");
    await say("Meera (17) -> DENIED (ERR_CLAIM_FAIL): age requirement not met.", 4500);

    // 8. Offline Toggle
    await desktop.getByRole("button", { name: /Simulate Network Loss/i }).click();
    await say("Offline mode: reader verifies from cached signed policy while network is down.", 4000);
    await desktop.getByRole("button", { name: /Restore Network/i }).click();
    await say("Network restored: queued hash-chained events sync automatically.", 3500);

    // 9. Smart Locker Metering + Mock UPI Payment
    await desktop.goto(`${BASE_URL}/sim/reader/dev_locker_07`);
    const lockPair = desktop.getByRole("button", { name: /Pair Reader/i });
    if (await lockPair.isVisible().catch(() => false)) {
      await desktop.locator("#pair-code").fill("LOCKR007");
      await lockPair.click();
    }
    await desktop.waitForTimeout(1500);
    await mobile.goto(`${BASE_URL}/wallet/onboard`);
    if (await mobile.locator("#onboard-pin").isVisible({ timeout: 1500 }).catch(() => false)) {
      await mobile.locator("#onboard-pin").fill("1234");
      await mobile.getByRole("button", { name: /Create Encrypted Keypair|Unlock & Continue/i }).click();
    }
    await mobile.getByRole("button", { name: /Aarav Rao/i }).click();
    await mobile.waitForTimeout(500);
    await mobile.getByRole("button", { name: /Verify XMLDSig & Issue Credential/i }).click();
    await mobile.waitForSelector("text=Signature Verified!");
    const lockCode = (await desktop.getByTestId("relay-code-display").innerText()).trim();
    await mobile.goto(`${BASE_URL}/wallet/present?code=${lockCode}`);
    await unlockIfPrompted(mobile);
    await mobile.getByRole("button", { name: /Verify Reader & Review Request/i }).click();
    await mobile.getByRole("button", { name: /Approve & Send/i }).click();
    await desktop.waitForSelector("text=GRANTED");
    await say("Smart Locker 07: metered session started at ₹2/min.", 3500);
    await desktop.getByRole("button", { name: /End Session & Bill/i }).click();
    await desktop.waitForSelector("text=MOCK PAYMENT");
    await desktop.screenshot({ path: path.join(shotDir, "06-mock-upi-payment.png") });
    await say("Mock UPI payment (no money moves) -> server-signed ttr1 receipt issued.", 4000);
    await desktop.getByRole("button", { name: /Simulate Successful Payment/i }).click();
    await desktop.waitForSelector("text=Signed Receipt Issued");
    await desktop.waitForTimeout(2500);

    // 10. Audit & Tamper Detection
    await desktop.goto(`${BASE_URL}/owner/audit`);
    await desktop.waitForSelector("[data-testid='audit-proof-status']");
    await desktop.screenshot({ path: path.join(shotDir, "07-audit-verified.png") });
    await say("Audit log: client-side Merkle inclusion proof VERIFIED ✔.", 4000);
    await desktop.getByLabel(/Simulate tampering/i).check();
    await desktop.waitForTimeout(800);
    await desktop.screenshot({ path: path.join(shotDir, "08-audit-tampered.png") });
    await say("Simulate tampering -> verification instantly catches TAMPER DETECTED ✘!", 4500);

    // 11. Closing
    await desktop.goto(`${BASE_URL}/`);
    await say("TapTrust by Team Dreamers (Ansika Singh, Bishnu Kumar Sardar) · CIT Bengaluru.", 4500);
    pushCaption("");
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

    // Write SRT captions
    const srt = captions
      .map((c, i) => `${i + 1}\n${fmtSrtTime(c.startMs)} --> ${fmtSrtTime(c.endMs)}\n${c.text}\n`)
      .join("\n");
    const srtPath = path.join(demoDir, "taptrust-demo.srt");
    fs.writeFileSync(srtPath, srt);
    console.log(`Wrote captions: ${srtPath}`);

    // Compose side-by-side MP4 with ffmpeg (desktop left, mobile right)
    const outMp4 = path.join(demoDir, "taptrust-demo.mp4");
    if (desktopVideo && mobileVideo) {
      try {
        execSync(
          `ffmpeg -y -i "${desktopVideo}" -i "${mobileVideo}" -filter_complex "[0:v]scale=1280:720[l];[1:v]scale=390:720:force_original_aspect_ratio=decrease,pad=400:720:(ow-iw)/2:(oh-ih)/2:color=#141619[r];[l][r]hstack=inputs=2[v]" -map "[v]" -c:v libx264 -pix_fmt yuv420p -r 30 -movflags +faststart "${outMp4}"`,
          { stdio: "inherit" },
        );
        console.log(`Composed video: ${outMp4} (${(fs.statSync(outMp4).size / 1024 / 1024).toFixed(2)} MB)`);
      } catch (err) {
        console.warn("ffmpeg composition failed; keeping raw .webm files:", err);
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
