import { execSync } from "node:child_process";

const steps: { name: string; cmd: string }[] = [
  { name: "Typecheck", cmd: "pnpm typecheck" },
  { name: "Lint", cmd: "pnpm lint" },
  { name: "Core unit tests + coverage", cmd: "pnpm test:core" },
  { name: "Web unit tests", cmd: "pnpm test:web" },
  { name: "Contract tests", cmd: "pnpm contracts:test" },
  { name: "Production build", cmd: "pnpm build" },
  { name: "Playwright E2E", cmd: "pnpm e2e" },
];

for (const step of steps) {
  console.log(`\n=== [verify] ${step.name}: ${step.cmd} ===`);
  execSync(step.cmd, { stdio: "inherit" });
}

console.log("\nAll verification checks passed!");
