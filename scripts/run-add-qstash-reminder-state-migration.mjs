#!/usr/bin/env node
/**
 * Run the QStash reminder state migration.
 * Adds notificationSettings.reminderJobId and reminderScheduleToken.
 */

import "dotenv/config";
import pg from "pg";

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://postgres:mysecretpassword@localhost:5432/work_hour_tracker";

const statements = [
  `ALTER TABLE "notificationSettings" ADD COLUMN IF NOT EXISTS "reminderJobId" text`,
  `ALTER TABLE "notificationSettings" ADD COLUMN IF NOT EXISTS "reminderScheduleToken" varchar(128)`,
];

async function run() {
  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i];
      if (!stmt) continue;
      console.log(
        `[${i + 1}/${statements.length}] Running: ${stmt.substring(0, 80)}...`
      );
      await client.query(stmt);
    }
    console.log("Migration add-qstash-reminder-state completed successfully.");
  } catch (err) {
    console.error("Migration failed:", err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
