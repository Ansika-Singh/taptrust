import { getDb, schema } from "./index";
import { runSeed } from "./seed-data";

declare global {
  var __taptrustSeedPromise: Promise<void> | undefined;
}

/**
 * Ensures demo seed data exists on first boot (no-op once devices exist).
 */
export async function ensureSeeded(): Promise<void> {
  if (globalThis.__taptrustSeedPromise) {
    return globalThis.__taptrustSeedPromise;
  }
  globalThis.__taptrustSeedPromise = (async () => {
    try {
      const db = await getDb();
      const existing = await db.select({ id: schema.devices.id }).from(schema.devices).limit(1);
      if (existing.length === 0) {
        await runSeed({ silent: true });
      }
    } catch (err) {
      globalThis.__taptrustSeedPromise = undefined;
      console.warn("ensureSeeded warning:", err);
    }
  })();
  return globalThis.__taptrustSeedPromise;
}
