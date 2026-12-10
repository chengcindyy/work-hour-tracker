import { and, eq } from "drizzle-orm";
import { getDb } from "../db";
import { users, workRecords, workers } from "../../drizzle/schema";

/**
 * Startup migration (runs on every boot, safe to repeat):
 * - Create a default worker for users that don't have one
 * - Attach that user's existing work records to the new worker
 *
 * Idempotent: users that already have a worker are skipped.
 */
export async function ensureDefaultWorkersForExistingUsers() {
  const db = await getDb();
  if (!db) {
    console.warn(
      "[Workers] Database not available, skipping default workers migration"
    );
    return;
  }

  try {
    const allUsers = await db.select().from(users);

    for (const user of allUsers) {
      // Skip users that already have a worker
      const existingWorkers = await db
        .select()
        .from(workers)
        .where(eq(workers.ownerUserId, user.id));

      if (existingWorkers.length > 0) {
        continue;
      }

      // Find this user's work records
      const recordsWithoutWorker = await db
        .select()
        .from(workRecords)
        .where(and(eq(workRecords.userId, user.id)));

      // Create a default worker even with no records, so the UI has a member to select
      const defaultWorkerName = user.name || "自己";

      const createdWorkers = await db
        .insert(workers)
        .values({
          ownerUserId: user.id,
          name: defaultWorkerName,
        })
        .returning();

      const created = createdWorkers[0];
      if (!created) {
        console.warn(
          "[Workers] Failed to create default worker for user",
          user.id
        );
        continue;
      }

      // Attach existing work records to the default worker
      if (recordsWithoutWorker.length > 0) {
        await db
          .update(workRecords)
          .set({ workerId: created.id })
          .where(eq(workRecords.userId, user.id));
      }
    }
  } catch (error) {
    console.error("[Workers] Failed to ensure default workers:", error);
  }
}
