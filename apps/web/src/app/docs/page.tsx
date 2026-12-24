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
        <h3 key={i} className="mt-7 text-lg font-bold text-[#0F5132]">
          {line.slice(4)}
        </h3>
      );
    }
    if (line.startsWith("## ")) {
      return (
        <h2 key={i} className="mt-10 border-b border-[#DFDDD4] pb-2 text-2xl font-bold text-[#141619]">
          {line.slice(3)}
        </h2>
      );
    }
    if (line.startsWith("# ")) {
      return (
        <h1 key={i} className="mt-1 text-3xl font-bold tracking-tight text-[#141619] sm:text-4xl">
          {line.slice(2)}
        </h1>
      );
    }
    if (line.startsWith("- ")) {
      return (
        <li key={i} className="ml-5 list-disc text-[15px] leading-relaxed text-[#4A5160]">
          {line.slice(2)}
        </li>
      );
    }
    if (line.startsWith("|")) {
      return (
        <div key={i} className="overflow-x-auto font-mono text-xs text-[#4A5160]">
          {line}
        </div>
      );
    }
    if (line.startsWith("> ")) {
      return (
        <blockquote
          key={i}
          className="my-3 border-l-4 border-[#0F5132] bg-[#E8F3EE] px-4 py-2.5 text-sm text-[#0F5132]"
        >
          {line.slice(2)}
        </blockquote>
      );
    }
    if (!line.trim()) return <div key={i} className="h-2" />;
    return (
      <p key={i} className="text-[15px] leading-relaxed text-[#374151]">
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
      <main className="tt-container flex-1 py-8 lg:py-12">
        <article className="mx-auto max-w-5xl tt-card p-6 sm:p-10 lg:p-12">
          {renderSimpleMarkdown(md)}
        </article>
      </main>
    </div>
  );
}
