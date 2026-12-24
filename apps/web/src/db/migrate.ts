import { neon } from "@neondatabase/serverless";
import { PGlite } from "@electric-sql/pglite";
import * as fs from "node:fs";
import * as path from "node:path";
import { SCHEMA_SQL } from "./ddl";

function loadEnvLocal() {
  for (const candidate of [
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(process.cwd(), "../../.env.local"),
  ]) {
    if (fs.existsSync(candidate)) {
      const content = fs.readFileSync(candidate, "utf8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        if (!process.env[key] && val) {
          process.env[key] = val.replace(/^"(.*)"$/, "$1").replace(/\\n/g, "\n");
        }
      }
      break;
    }
  }
}

async function migrate() {
  loadEnvLocal();
  const statements = SCHEMA_SQL.split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    console.log("Applying schema to Neon Postgres...");
    const sql = neon(databaseUrl);
    for (const stmt of statements) {
      await sql.query(stmt);
    }
    console.log(`Applied ${statements.length} DDL statements to Postgres.`);
    return;
  }

  const rootCandidate = fs.existsSync(path.join(process.cwd(), "pnpm-workspace.yaml"))
    ? process.cwd()
    : path.resolve(process.cwd(), "../..");
  const dir = process.env.PGLITE_DATA_DIR || path.join(rootCandidate, ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  await pg.waitReady;
  await pg.exec(SCHEMA_SQL);
  await pg.close();
  console.log(`Applied schema to local PGlite at ${dir}`);
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
