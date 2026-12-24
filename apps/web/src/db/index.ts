import * as fs from "node:fs";
import * as path from "node:path";
import { neon } from "@neondatabase/serverless";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzleNeon, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { SCHEMA_SQL } from "./ddl";

export type AppDb = NeonHttpDatabase<typeof schema> | PgliteDatabase<typeof schema>;

declare global {
  var __taptrustDbPromise: Promise<AppDb> | undefined;
  var __taptrustPglite: PGlite | undefined;
}

function resolvePgliteDir(): string {
  if (process.env.VERCEL) {
    const dir = "/tmp/taptrust-pglite";
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
  // Walk up to monorepo root if running inside apps/web
  const cwd = process.cwd();
  const rootCandidate = fs.existsSync(path.join(cwd, "pnpm-workspace.yaml"))
    ? cwd
    : path.resolve(cwd, "../..");
  const dir = process.env.PGLITE_DATA_DIR || path.join(rootCandidate, ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function initDb(): Promise<AppDb> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const sql = neon(databaseUrl);
    const db = drizzleNeon(sql, { schema });
    return db;
  }

  // Local / CI fallback: in-process PGlite (Postgres compatible, no Docker)
  const dir = resolvePgliteDir();
  const isMemory = dir === "memory://";
  const client = isMemory ? new PGlite() : new PGlite(dir);
  await client.waitReady;
  await client.exec(SCHEMA_SQL);
  globalThis.__taptrustPglite = client;
  return drizzlePglite(client, { schema });
}

export async function getDb(): Promise<AppDb> {
  if (!globalThis.__taptrustDbPromise) {
    globalThis.__taptrustDbPromise = initDb();
  }
  return globalThis.__taptrustDbPromise;
}

export async function resetDbForTests(): Promise<AppDb> {
  const client = new PGlite();
  await client.waitReady;
  await client.exec(SCHEMA_SQL);
  globalThis.__taptrustPglite = client;
  const db = drizzlePglite(client, { schema });
  globalThis.__taptrustDbPromise = Promise.resolve(db);
  return db;
}

export { schema };
