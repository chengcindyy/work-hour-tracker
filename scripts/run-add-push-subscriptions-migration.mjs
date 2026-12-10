#!/usr/bin/env node
/**
 * Run the pushSubscriptions table migration
 * For an existing database that only needs the pushSubscriptions table
 * Usage: pnpm run db:migrate-add-push-subscriptions
 */
import "dotenv/config";
import pg from "pg";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  const dbUrl =
    process.env.DATABASE_URL ||
    "postgresql://postgres:mysecretpassword@localhost:5432/work_hour_tracker";

  const sqlPath = join(__dirname, "../drizzle/0007_add_push_subscriptions.sql");
  const sql = readFileSync(sqlPath, "utf-8");

  const client = new pg.Client({ connectionString: dbUrl });
  try {
    await client.connect();
    await client.query(sql);
    console.log("pushSubscriptions migration complete");
  } catch (err) {
    if (err.message?.includes("already exists")) {
      console.log("pushSubscriptions table already exists, skipping");
    } else {
      console.error("Migration failed:", err);
      process.exit(1);
    }
  } finally {
    await client.end();
  }
}

main();
