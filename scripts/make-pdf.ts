import { chromium } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inlineMd(s: string): string {
  let out = escapeHtml(s);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt: string, src: string) => {
    const abs = path.resolve(process.cwd(), "docs", src);
    if (fs.existsSync(abs)) {
      const b64 = fs.readFileSync(abs).toString("base64");
      return `<figure><img src="data:image/png;base64,${b64}" alt="${escapeHtml(alt)}" /><figcaption>${escapeHtml(alt)}</figcaption></figure>`;
    }
    return `<p><em>[Image: ${escapeHtml(alt)}]</em></p>`;
  });
  out = out.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>');
  return out;
}

function markdownToHtml(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let inCode = false;
  let inList = false;
  let inTable = false;

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };
  const closeTable = () => {
    if (inTable) {
      out.push("</tbody></table>");
      inTable = false;
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      closeList();
      closeTable();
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
      closeList();
      const cells = line
        .trim()
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      if (cells.every((c) => /^[-: ]+$/.test(c))) {
        continue;
      }
      if (!inTable) {
        out.push("<table><thead><tr>" + cells.map((c) => `<th>${inlineMd(c)}</th>`).join("") + "</tr></thead><tbody>");
        inTable = true;
      } else {
        out.push("<tr>" + cells.map((c) => `<td>${inlineMd(c)}</td>`).join("") + "</tr>");
      }
      continue;
    } else {
      closeTable();
    }

    if (line.startsWith("# ")) {
      closeList();
      out.push(`<h1>${inlineMd(line.slice(2))}</h1>`);
    } else if (line.startsWith("## ")) {
      closeList();
      out.push(`<h2>${inlineMd(line.slice(3))}</h2>`);
    } else if (line.startsWith("### ")) {
      closeList();
      out.push(`<h3>${inlineMd(line.slice(4))}</h3>`);
    } else if (line.startsWith("> ")) {
      closeList();
      out.push(`<blockquote>${inlineMd(line.slice(2))}</blockquote>`);
    } else if (line.startsWith("- ")) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inlineMd(line.slice(2))}</li>`);
    } else if (!line.trim()) {
      closeList();
    } else if (line.trim() === "---") {
      closeList();
      out.push("<hr />");
    } else {
      closeList();
      out.push(`<p>${inlineMd(line)}</p>`);
    }
  }
  closeList();
  closeTable();

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; line-height: 1.55; max-width: 820px; margin: 0 auto; padding: 24px 32px; font-size: 11pt; }
  h1 { color: #0a1020; border-bottom: 3px solid #2dd4bf; padding-bottom: 8px; margin-top: 0; font-size: 22pt; }
  h2 { color: #0f2942; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 24px; font-size: 15pt; }
  h3 { color: #0d9488; margin-top: 16px; font-size: 12pt; }
  code { background: #f1f5f9; padding: 1px 4px; border-radius: 4px; font-family: Consolas, monospace; font-size: 9.5pt; }
  pre { background: #0a1020; color: #e2e8f0; padding: 12px 14px; border-radius: 8px; overflow-x: auto; font-size: 8.5pt; line-height: 1.4; }
  pre code { background: transparent; color: inherit; padding: 0; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 9.5pt; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #0a1020; color: #e8eef9; }
  tr:nth-child(even) td { background: #f8fafc; }
  blockquote { border-left: 4px solid #2dd4bf; background: #f0fdfa; margin: 12px 0; padding: 8px 14px; color: #115e59; }
  figure { margin: 16px 0; page-break-inside: avoid; }
  figure img { width: 100%; border: 1px solid #cbd5e1; border-radius: 8px; }
  figcaption { font-size: 9pt; color: #475569; text-align: center; margin-top: 4px; }
  hr { border: none; border-top: 1px solid #cbd5e1; margin: 20px 0; }
  a { color: #0d9488; }
</style>
</head>
<body>${out.join("\n")}</body>
</html>`;
}

async function main() {
  const mdPath = path.resolve(process.cwd(), "docs/PROJECT_DOCUMENTATION.md");
  const pdfPath = path.resolve(process.cwd(), "docs/TapTrust_Project_Documentation.pdf");
  const md = fs.readFileSync(mdPath, "utf8");
  const html = markdownToHtml(md);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.pdf({
      path: pdfPath,
      format: "A4",
      margin: { top: "14mm", bottom: "16mm", left: "14mm", right: "14mm" },
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: `<div style="font-size:8px;color:#64748b;width:100%;text-align:right;padding-right:14mm;">TapTrust — Project Documentation</div>`,
      footerTemplate: `<div style="font-size:8px;color:#64748b;width:100%;text-align:center;">Prototype using synthetic sample data · Team Dreamers, CIT Bengaluru · Page <span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
    });
    console.log(`Generated PDF: ${pdfPath} (${(fs.statSync(pdfPath).size / 1024).toFixed(1)} KB)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
