/**
 * Run the 0001_add_workers migration on its own.
 * For an existing database (e.g. created with db:push or by hand)
 * where `pnpm exec drizzle-kit migrate` fails because it replays from 0000.
 *
 * Usage (from the project root):
 *   DATABASE_URL="postgresql://postgres:mysecretpassword@localhost:5432/work_hour_tracker" node scripts/run-add-workers-migration.mjs
 * or, with DATABASE_URL set in .env:
 *   node scripts/run-add-workers-migration.mjs
 */

import "dotenv/config";
import pg from "pg";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");
const migrationPath = join(projectRoot, "drizzle", "0001_add_workers.sql");

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://postgres:mysecretpassword@localhost:5432/work_hour_tracker";

async function run() {
  const sql = readFileSync(migrationPath, "utf-8");
  const statements = sql
    .split(/--> statement-breakpoint\n?/)
    .map((s) => s.replace(/^\s*--[^\n]*\n?/gm, "").trim())
    .filter((s) => s.length > 0);

  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i];
      if (!stmt) continue;
      console.log(`[${i + 1}/${statements.length}] Running statement...`);
      await client.query(stmt);
    }
    console.log("Migration 0001_add_workers completed successfully.");
  } catch (err) {
    console.error("Migration failed:", err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
