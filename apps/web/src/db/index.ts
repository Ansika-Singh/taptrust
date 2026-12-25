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

function getDatabaseUrl(): string | undefined {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    undefined
  );
}

async function initDb(): Promise<AppDb> {
  const databaseUrl = getDatabaseUrl();
  if (databaseUrl) {
    const sql = neon(databaseUrl);
    // Auto-create identity_records table & indexes on Neon Postgres (safe & idempotent)
    try {
      await sql.query(
        `CREATE TABLE IF NOT EXISTS identity_records (
          id text PRIMARY KEY,
          username text NOT NULL,
          username_key text NOT NULL,
          doc_type text NOT NULL,
          dob text NOT NULL,
          age integer NOT NULL,
          is_adult boolean NOT NULL,
          doc_last4 text,
          document_image text NOT NULL,
          face_image text NOT NULL,
          verify_code text NOT NULL,
          code_expires_at integer NOT NULL,
          code_used_at integer,
          verified_by_phone_at integer,
          visit_count integer NOT NULL DEFAULT 0,
          last_visit_at integer,
          created_at integer NOT NULL
        )`,
      );
      await sql.query(`ALTER TABLE identity_records ADD COLUMN IF NOT EXISTS code_used_at integer`);
      await sql.query(`ALTER TABLE identity_records ADD COLUMN IF NOT EXISTS verified_by_phone_at integer`);
      await sql.query(`ALTER TABLE identity_records ADD COLUMN IF NOT EXISTS visit_count integer NOT NULL DEFAULT 0`);
      await sql.query(`ALTER TABLE identity_records ADD COLUMN IF NOT EXISTS last_visit_at integer`);
      await sql.query(`CREATE INDEX IF NOT EXISTS idx_identity_records_username_key ON identity_records (username_key)`);
      await sql.query(`CREATE INDEX IF NOT EXISTS idx_identity_records_verify_code ON identity_records (verify_code)`);
    } catch (err) {
      console.error("Neon identity_records auto-migrate warning:", err);
    }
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
