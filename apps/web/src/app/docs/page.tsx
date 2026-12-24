import * as fs from "node:fs";
import * as path from "node:path";
import { TopNav } from "@/components/TopNav";
import { getServerConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

function loadDocMarkdown(): string {
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, "docs", "PROJECT_DOCUMENTATION.md"),
    path.resolve(cwd, "../../docs/PROJECT_DOCUMENTATION.md"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(/* turbopackIgnore: true */ p)) {
      return fs.readFileSync(/* turbopackIgnore: true */ p, "utf8");
    }
  }
  return "# TapTrust Documentation\n\nDocumentation is generated in `docs/PROJECT_DOCUMENTATION.md`.";
}

function renderSimpleMarkdown(md: string) {
  const lines = md.split(/\r?\n/);
  return lines.map((line, i) => {
    if (line.startsWith("### ")) {
      return (
        <h3 key={i} className="mt-6 text-lg font-semibold text-[#2DD4BF]">
          {line.slice(4)}
        </h3>
      );
    }
    if (line.startsWith("## ")) {
      return (
        <h2 key={i} className="mt-8 border-b border-[#25345A] pb-2 text-xl font-bold text-[#E8EEF9]">
          {line.slice(3)}
        </h2>
      );
    }
    if (line.startsWith("# ")) {
      return (
        <h1 key={i} className="mt-2 text-3xl font-bold text-[#E8EEF9]">
          {line.slice(2)}
        </h1>
      );
    }
    if (line.startsWith("- ")) {
      return (
        <li key={i} className="ml-5 list-disc text-sm text-[#93A3BF]">
          {line.slice(2)}
        </li>
      );
    }
    if (line.startsWith("|")) {
      return (
        <div key={i} className="font-mono text-xs text-[#93A3BF]">
          {line}
        </div>
      );
    }
    if (!line.trim()) return <div key={i} className="h-2" />;
    return (
      <p key={i} className="text-sm leading-relaxed text-[#CBD5E1]">
        {line}
      </p>
    );
  });
}

export default function DocsPage() {
  const md = loadDocMarkdown();
  const cfg = getServerConfig();

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav chainMode={cfg.chainMode} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <article className="tt-card p-6 sm:p-10">{renderSimpleMarkdown(md)}</article>
      </main>
    </div>
  );
}
