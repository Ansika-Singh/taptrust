import { chromium } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Generates a hackathon-submission-ready, print-polished A4 PDF:
 *   docs/TapTrust_Project_Documentation.pdf
 *
 * Includes:
 *   - Dedicated editorial cover page (matches TapTrust's #141619 / #0F5132 / #F4F3EF theme)
 *   - Table of Contents with section descriptions
 *   - Styled tables, callouts, monospace protocol diagrams, and page-break protection
 *   - High-resolution embedded screenshots (desktop 2-per-page or full width, mobile pairs side-by-side)
 */

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function imgDataUri(relPathFromDocs: string): string | null {
  const abs = path.resolve(process.cwd(), "docs", relPathFromDocs);
  if (!fs.existsSync(abs)) return null;
  return `data:image/png;base64,${fs.readFileSync(abs).toString("base64")}`;
}

function inlineMd(s: string): string {
  let out = escapeHtml(s);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>');
  out = out.replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2">$2</a>');
  return out;
}

function renderGalleryHtml(): string {
  const fig = (file: string, caption: string, cls = "shot-wide") => {
    const uri = imgDataUri(file);
    if (!uri) return "";
    return `<figure class="${cls}"><img src="${uri}" alt="${escapeHtml(caption)}" /><figcaption>${escapeHtml(caption)}</figcaption></figure>`;
  };

  return `
  <div class="gallery-block">
    ${fig("screenshots/01-landing.png", "Figure 1 — Responsive Landing Page (1536×864): split hero with live reader & phone consent preview")}
    ${fig("screenshots/02-owner-devices.png", "Figure 2 — Owner Console: KPI metrics, pairing codes, and all 4 seeded readers")}
  </div>
  <div class="page-break"></div>
  <div class="mobile-pair">
    ${fig("screenshots/03-wallet-home.png", "Figure 3 — Holder Wallet PWA (390×844): derived credential with SAMPLE DATA badge", "shot-mobile")}
    ${fig("screenshots/04-wallet-consent.png", "Figure 4 — Explicit Consent Screen: clearly lists what the reader WILL and will NOT learn", "shot-mobile")}
  </div>
  <div class="gallery-block">
    ${fig("screenshots/05-reader-granted.png", "Figure 5 — Simulated Reader: offline Ed25519 verification result (GRANTED · OK) & QR challenge")}
  </div>
  <div class="page-break"></div>
  <div class="gallery-block">
    ${fig("screenshots/06-mock-upi-payment.png", "Figure 6 — Smart Locker 07: live metered session & Mock UPI QR payment sheet (ttr1 receipt)")}
  </div>
  <div class="page-break"></div>
  <div class="gallery-block">
    ${fig("screenshots/07-audit-verified.png", "Figure 7 — Audit Log: client-side Merkle inclusion proof VERIFIED against anchored batch root")}
    ${fig("screenshots/08-audit-tampered.png", "Figure 8 — Tamper Detection: modifying a single byte immediately triggers TAMPER DETECTED")}
  </div>`;
}

function markdownToBodyHtml(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let inCode = false;
  let inList = false;
  let inOrdered = false;
  let inTable = false;
  let skipFirstH1 = true;
  let skipCoverMeta = true;
  let inScreenshots = false;

  const closeAll = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
    if (inOrdered) {
      out.push("</ol>");
      inOrdered = false;
    }
    if (inTable) {
      out.push("</tbody></table>");
      inTable = false;
    }
  };

  for (const line of lines) {
    // Skip duplicate top title/blockquote since we render a dedicated cover page
    if (skipFirstH1 && line.startsWith("# ")) {
      skipFirstH1 = false;
      continue;
    }
    if (skipCoverMeta) {
      if (line.trim() === "---") {
        skipCoverMeta = false;
      }
      continue;
    }

    if (line.startsWith("## 9. Product Screenshots")) {
      closeAll();
      inScreenshots = true;
      out.push(`<div class="page-break"></div><h2>9. Product Screenshots</h2>`);
      out.push(
        `<p class="section-lead">Real captures from the live redesigned interface across 15&quot; laptop (1536×864) and mobile Wallet PWA (390×844) viewports.</p>`,
      );
      out.push(renderGalleryHtml());
      continue;
    }
    if (inScreenshots) {
      if (line.startsWith("## ")) {
        inScreenshots = false;
        out.push(`<div class="page-break"></div>`);
      } else {
        continue;
      }
    }

    if (line.trim().startsWith("```")) {
      closeAll();
      if (!inCode) {
        out.push("<pre><code>");
        inCode = true;
      } else {
        out.push("</code></pre>");
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      out.push(escapeHtml(line) + "\n");
      continue;
    }

    if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      if (inOrdered) {
        out.push("</ol>");
        inOrdered = false;
      }
      const cells = line
        .trim()
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      if (cells.every((c) => /^[-: ]+$/.test(c))) continue;
      if (!inTable) {
        out.push(
          `<table><thead><tr>${cells.map((c) => `<th>${inlineMd(c)}</th>`).join("")}</tr></thead><tbody>`,
        );
        inTable = true;
      } else {
        out.push(`<tr>${cells.map((c) => `<td>${inlineMd(c)}</td>`).join("")}</tr>`);
      }
      continue;
    } else if (inTable) {
      out.push("</tbody></table>");
      inTable = false;
    }

    if (line.startsWith("## ")) {
      closeAll();
      if (line.startsWith("## 5.")) {
        out.push(`<div class="page-break"></div>`);
      }
      out.push(`<h2>${inlineMd(line.slice(3))}</h2>`);
    } else if (line.startsWith("### ")) {
      closeAll();
      out.push(`<h3>${inlineMd(line.slice(4))}</h3>`);
    } else if (line.startsWith("> ")) {
      closeAll();
      out.push(`<blockquote class="callout">${inlineMd(line.slice(2))}</blockquote>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      if (!inOrdered) {
        out.push("<ol>");
        inOrdered = true;
      }
      out.push(`<li>${inlineMd(line.replace(/^\d+\.\s+/, ""))}</li>`);
    } else if (line.startsWith("- ")) {
      if (inOrdered) {
        out.push("</ol>");
        inOrdered = false;
      }
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inlineMd(line.slice(2))}</li>`);
    } else if (!line.trim()) {
      closeAll();
    } else if (line.trim() === "---") {
      closeAll();
      out.push("<hr />");
    } else {
      closeAll();
      out.push(`<p>${inlineMd(line)}</p>`);
    }
  }
  closeAll();
  return out.join("\n");
}

function buildFullHtml(md: string): string {
  const body = markdownToBodyHtml(md);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>TapTrust — Hackathon Project Documentation</title>
<style>
  @page {
    size: A4;
    margin: 16mm 14mm 16mm 14mm;
  }
  @page :first {
    margin: 0;
  }

  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Inter", "Segoe UI", Arial, sans-serif;
    color: #141619;
    font-size: 9.6pt;
    line-height: 1.5;
    background: #FFFFFF;
  }

  /* ── COVER PAGE ── */
  .cover {
    width: 210mm;
    height: 297mm;
    background: #F4F3EF;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 0;
    page-break-after: always;
    overflow: hidden;
  }
  .cover-top {
    background: #141619;
    color: #FFFFFF;
    padding: 20mm 18mm 18mm 18mm;
  }
  .cover-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 22mm;
  }
  .cover-logo {
    width: 34px;
    height: 34px;
    border-radius: 9px;
    background: #0F5132;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #FFFFFF;
    font-weight: 800;
    font-size: 16px;
  }
  .cover-brand-name {
    font-size: 16pt;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .cover-tag {
    display: inline-block;
    border: 1px solid #166534;
    background: rgba(15,81,50,0.35);
    color: #86EFAC;
    border-radius: 999px;
    padding: 4px 12px;
    font-size: 8.5pt;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    margin-bottom: 12px;
  }
  .cover-title {
    font-size: 36pt;
    line-height: 1.08;
    font-weight: 800;
    letter-spacing: -0.03em;
    margin: 0 0 14px 0;
    color: #FFFFFF;
  }
  .cover-title span { color: #86EFAC; }
  .cover-sub {
    font-size: 12pt;
    line-height: 1.5;
    color: #CBD5E1;
    max-width: 155mm;
    margin: 0;
  }

  .cover-mid {
    padding: 16mm 18mm;
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .cover-stats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-bottom: 14mm;
  }
  .stat-box {
    background: #FFFFFF;
    border: 1px solid #DFDDD4;
    border-radius: 10px;
    padding: 12px 13px;
  }
  .stat-val {
    font-size: 17pt;
    font-weight: 800;
    color: #0F5132;
    line-height: 1.1;
  }
  .stat-lbl {
    font-size: 7.5pt;
    color: #525866;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-top: 4px;
    font-weight: 600;
  }

  .cover-meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    background: #FFFFFF;
    border: 1px solid #DFDDD4;
    border-radius: 12px;
    padding: 16px 18px;
  }
  .meta-item label {
    display: block;
    font-size: 7.5pt;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #6C7382;
    font-weight: 700;
    margin-bottom: 3px;
  }
  .meta-item div {
    font-size: 9.5pt;
    color: #141619;
    font-weight: 600;
    word-break: break-all;
  }
  .meta-item a { color: #0F5132; text-decoration: none; }

  .cover-footer {
    border-top: 1px solid #DFDDD4;
    padding: 8mm 18mm;
    background: #ECEAE3;
    font-size: 8pt;
    color: #525866;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  /* ── TOC PAGE ── */
  .toc-box {
    background: #F9F8F5;
    border: 1px solid #DFDDD4;
    border-radius: 12px;
    padding: 18px 22px;
    margin: 14px 0 20px 0;
  }
  .toc-title {
    font-size: 13pt;
    font-weight: 800;
    color: #141619;
    margin: 0 0 12px 0;
    padding-bottom: 8px;
    border-bottom: 2px solid #0F5132;
  }
  .toc-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 22px;
    font-size: 9.2pt;
  }
  .toc-item {
    display: flex;
    gap: 8px;
    padding: 3px 0;
    border-bottom: 1px dotted #DFDDD4;
  }
  .toc-num {
    font-weight: 700;
    color: #0F5132;
    font-family: Consolas, monospace;
    width: 22px;
  }

  /* ── CONTENT ── */
  .content { padding: 0; }
  h2 {
    font-size: 14.5pt;
    font-weight: 800;
    color: #141619;
    margin: 18px 0 8px 0;
    padding-bottom: 5px;
    border-bottom: 2px solid #0F5132;
    letter-spacing: -0.01em;
    page-break-after: avoid;
  }
  h3 {
    font-size: 10.8pt;
    font-weight: 700;
    color: #0F5132;
    margin: 13px 0 5px 0;
    page-break-after: avoid;
  }
  p { margin: 5px 0 7px 0; color: #2D323B; }
  .section-lead { color: #525866; font-size: 9pt; margin-bottom: 10px; }
  ul, ol { margin: 5px 0 8px 0; padding-left: 18px; color: #2D323B; }
  li { margin: 3px 0; }
  hr { border: none; border-top: 1px solid #DFDDD4; margin: 14px 0; }
  a { color: #0F5132; text-decoration: none; }
  code {
    background: #F4F3EF;
    border: 1px solid #E2E0D8;
    border-radius: 4px;
    padding: 0.5px 3.5px;
    font-family: Consolas, "Courier New", monospace;
    font-size: 8.3pt;
    color: #141619;
  }
  pre {
    background: #141619;
    color: #E5E7EB;
    padding: 11px 14px;
    border-radius: 8px;
    font-size: 7.9pt;
    line-height: 1.42;
    overflow: hidden;
    margin: 9px 0 12px 0;
    page-break-inside: avoid;
  }
  pre code {
    background: transparent;
    border: none;
    color: inherit;
    padding: 0;
    font-size: inherit;
  }
  blockquote.callout {
    margin: 10px 0;
    padding: 9px 13px;
    background: #E8F3EE;
    border-left: 3.5px solid #0F5132;
    border-radius: 0 7px 7px 0;
    color: #0F5132;
    font-size: 8.9pt;
    page-break-inside: avoid;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 12px 0;
    font-size: 8.2pt;
    page-break-inside: avoid;
  }
  th, td {
    border: 1px solid #DFDDD4;
    padding: 5.5px 7px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #141619;
    color: #FFFFFF;
    font-weight: 600;
    font-size: 7.8pt;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  tr:nth-child(even) td { background: #F9F8F5; }

  .page-break { page-break-before: always; }

  /* ── SCREENSHOT GALLERY ── */
  .gallery-block {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  figure.shot-wide {
    margin: 0;
    border: 1px solid #DFDDD4;
    border-radius: 8px;
    overflow: hidden;
    background: #F9F8F5;
    page-break-inside: avoid;
  }
  figure.shot-wide img {
    display: block;
    width: 100%;
    height: auto;
    max-height: 112mm;
    object-fit: contain;
    background: #F4F3EF;
  }
  .mobile-pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    margin: 0 0 12px 0;
    page-break-inside: avoid;
  }
  figure.shot-mobile {
    margin: 0;
    border: 1px solid #DFDDD4;
    border-radius: 8px;
    overflow: hidden;
    background: #F9F8F5;
  }
  figure.shot-mobile img {
    display: block;
    width: 100%;
    height: auto;
    max-height: 142mm;
    object-fit: contain;
    background: #F4F3EF;
  }
  figcaption {
    font-size: 7.8pt;
    color: #4A5160;
    padding: 5px 8px;
    border-top: 1px solid #ECEAE3;
    background: #FFFFFF;
    text-align: center;
    font-weight: 500;
  }
</style>
</head>
<body>

  <!-- DEDICATED COVER PAGE -->
  <section class="cover">
    <div class="cover-top">
      <div class="cover-brand">
        <div class="cover-logo">T</div>
        <div class="cover-brand-name">TapTrust</div>
      </div>
      <div class="cover-tag">Unstop Hackathon Submission · Smartify the Physical World</div>
      <h1 class="cover-title">Prove a claim,<br /><span>never your identity.</span></h1>
      <p class="cover-sub">
        A consent-first identity wallet and offline-verifiable smart physical access system for doors,
        metered lockers, EV chargers, and restricted labs — with tamper-evident Merkle-anchored logs.
      </p>
    </div>

    <div class="cover-mid">
      <div class="cover-stats">
        <div class="stat-box">
          <div class="stat-val">90+</div>
          <div class="stat-lbl">Automated Tests</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">96.6%</div>
          <div class="stat-lbl">Core Coverage</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">0 PII</div>
          <div class="stat-lbl">Stored On Server</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">15</div>
          <div class="stat-lbl">Demo Video Scenes</div>
        </div>
      </div>

      <div class="cover-meta-grid">
        <div class="meta-item">
          <label>Team</label>
          <div>Team Dreamers — CIT Bengaluru</div>
        </div>
        <div class="meta-item">
          <label>Members</label>
          <div>Ansika Singh · Bishnu Kumar Sardar</div>
        </div>
        <div class="meta-item">
          <label>Live Deployment (Vercel)</label>
          <div><a href="https://github.com/Ansika-Singh/taptrust">https://github.com/Ansika-Singh/taptrust</a></div>
        </div>
        <div class="meta-item">
          <label>Source Repository (GitHub)</label>
          <div><a href="https://github.com/Ansika-Singh/taptrust">github.com/Ansika-Singh/taptrust</a></div>
        </div>
        <div class="meta-item">
          <label>Demo Video (2:42, H.264)</label>
          <div><a href="https://github.com/Ansika-Singh/taptrust/blob/main/demo/taptrust-demo.mp4">demo/taptrust-demo.mp4</a></div>
        </div>
        <div class="meta-item">
          <label>Demo Credentials</label>
          <div>Owner: <code>demo1234</code> · Invite: <code>INV-HOSTEL-DEMO</code></div>
        </div>
        <div class="meta-item">
          <label>Challenge Area</label>
          <div>Smart Access, Payments &amp; IoT</div>
        </div>
        <div class="meta-item">
          <label>Submission Date</label>
          <div>24 December 2026</div>
        </div>
      </div>
    </div>

    <div class="cover-footer">
      <span><strong>Disclaimer:</strong> Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI or the Government of India.</span>
      <span>MIT License</span>
    </div>
  </section>

  <!-- TABLE OF CONTENTS -->
  <div class="toc-box">
    <div class="toc-title">Table of Contents</div>
    <div class="toc-list">
      <div class="toc-item"><span class="toc-num">01</span><span>Executive Summary</span></div>
      <div class="toc-item"><span class="toc-num">07</span><span>Security &amp; Threat Model</span></div>
      <div class="toc-item"><span class="toc-num">02</span><span>Problem Statement &amp; Solution</span></div>
      <div class="toc-item"><span class="toc-num">08</span><span>Verification &amp; Test Results</span></div>
      <div class="toc-item"><span class="toc-num">03</span><span>System Architecture &amp; Monorepo</span></div>
      <div class="toc-item"><span class="toc-num">09</span><span>Product Screenshots</span></div>
      <div class="toc-item"><span class="toc-num">04</span><span>Protocol Specification</span></div>
      <div class="toc-item"><span class="toc-num">10</span><span>Honest Disclosures &amp; Roadmap</span></div>
      <div class="toc-item"><span class="toc-num">05</span><span>Application Routes &amp; APIs</span></div>
      <div class="toc-item"><span class="toc-num">11</span><span>Team &amp; License</span></div>
      <div class="toc-item"><span class="toc-num">06</span><span>Smart Contract &amp; ESP32 Firmware</span></div>
    </div>
  </div>

  <!-- MAIN BODY -->
  <main class="content">
    ${body}
  </main>

</body>
</html>`;
}

async function main() {
  const mdPath = path.resolve(process.cwd(), "docs/PROJECT_DOCUMENTATION.md");
  const pdfPath = path.resolve(process.cwd(), "docs/TapTrust_Project_Documentation.pdf");
  const md = fs.readFileSync(mdPath, "utf8");
  const html = buildFullHtml(md);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.pdf({
      path: pdfPath,
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: `<div style="font-size:7.5px;color:#6C7382;width:100%;display:flex;justify-content:space-between;padding:0 14mm;font-family:Inter,Arial,sans-serif;"><span><strong>TapTrust</strong> — Hackathon Project Documentation</span><span>Team Dreamers · CIT Bengaluru</span></div>`,
      footerTemplate: `<div style="font-size:7.5px;color:#6C7382;width:100%;display:flex;justify-content:space-between;padding:0 14mm;font-family:Inter,Arial,sans-serif;"><span>Synthetic sample data · Not affiliated with UIDAI or Govt. of India</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    });
    const kb = (fs.statSync(pdfPath).size / 1024).toFixed(1);
    console.log(`Generated polished submission PDF: ${pdfPath} (${kb} KB)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
