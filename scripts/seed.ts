import { ensureEnvLoaded } from "../apps/web/src/lib/env";
import { runSeed } from "../apps/web/src/db/seed-data";

async function main() {
  ensureEnvLoaded();
  await runSeed();
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
