/**
 * Run the 0002_add_service_types_worker migration on its own.
 * For an existing database (e.g. created with db:push or by hand)
 * that doesn't have the serviceTypes-to-worker relation yet.
 *
 * Usage (from the project root):
 *   DATABASE_URL="postgresql://postgres:mysecretpassword@localhost:5432/work_hour_tracker" node scripts/run-add-service-types-worker-migration.mjs
 * or, with DATABASE_URL set in .env:
 *   node scripts/run-add-service-types-worker-migration.mjs
 */

import "dotenv/config";
import pg from "pg";

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://postgres:mysecretpassword@localhost:5432/work_hour_tracker";

const statements = [
  // 1. Add a nullable workerId column if missing
  `ALTER TABLE "serviceTypes" ADD COLUMN IF NOT EXISTS "workerId" integer NULL;`,
  // 2. Assign each service type to a member of the shop's owner
  `UPDATE "serviceTypes" st
   SET "workerId" = w.id
   FROM "shops" s
   JOIN "workers" w
     ON w."ownerUserId" = s."userId"
   WHERE st."shopId" = s."id"
     AND st."workerId" IS NULL;`,
  // 3. Fall back to any existing member for remaining NULLs so NOT NULL doesn't fail
  `UPDATE "serviceTypes" st
   SET "workerId" = (
     SELECT w2.id FROM "workers" w2 ORDER BY w2.id LIMIT 1
   )
   WHERE st."workerId" IS NULL;`,
  // 4. Make the column NOT NULL
  `ALTER TABLE "serviceTypes" ALTER COLUMN "workerId" SET NOT NULL;`,
  // 5. Add the foreign key if missing
  `ALTER TABLE "serviceTypes"
   ADD CONSTRAINT "serviceTypes_workerId_workers_id_fk"
   FOREIGN KEY ("workerId") REFERENCES "public"."workers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;`,
];

async function run() {
  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i];
      if (!stmt) continue;
      console.log(`[${i + 1}/${statements.length}] Running statement...`);
      await client.query(stmt);
    }
    console.log(
      "Migration 0002_add_service_types_worker completed successfully."
    );
  } catch (err) {
    console.error("Migration failed:", err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
