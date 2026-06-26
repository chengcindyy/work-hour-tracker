import { getUsersDueForReminderNow } from "../db";
import { sendPushToUser } from "./pushService";

let intervalId: ReturnType<typeof setInterval> | null = null;

export function startPushReminderScheduler(): void {
  if (intervalId) return;

  intervalId = setInterval(async () => {
    try {
      const userIds = await getUsersDueForReminderNow();
      for (const userId of userIds) {
        await sendPushToUser(userId);
      }
    } catch (err) {
      console.warn("[PushScheduler] Error:", err);
    }
  }, 60 * 1000);
}

export function stopPushReminderScheduler(): void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}
