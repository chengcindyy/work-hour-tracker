import type { Request } from "express";
import {
  getNotificationSettings,
  getUserPreferencesForUser,
  upsertNotificationSettings,
} from "../db";
import { ENV } from "./env";
import {
  buildAppOrigin,
  cancelReminderJob,
  isLoopbackAppOrigin,
  isQStashReminderConfigured,
  parseReminderDays,
  publishReminderJob,
} from "./reminderJobs";

/** Reschedule a user's QStash reminder in their preferred time zone (called when the time zone or settings change) */
export async function rescheduleUserPushReminders(
  userId: number,
  req: Pick<Request, "protocol" | "get">
): Promise<void> {
  const settings = await getNotificationSettings(userId);
  if (!settings) return;

  const appOrigin = buildAppOrigin({
    protocol: req.protocol,
    host: req.get("host"),
  });

  const shouldUseQStash =
    isQStashReminderConfigured() &&
    !isLoopbackAppOrigin(appOrigin) &&
    Boolean(ENV.vapidPublicKey && ENV.vapidPrivateKey) &&
    settings.isEnabled;

  const reminderDays = parseReminderDays(settings.reminderDays);
  const hasSchedule = shouldUseQStash && reminderDays.length > 0;

  if (settings.reminderJobId) {
    try {
      await cancelReminderJob(settings.reminderJobId);
    } catch (cancelError) {
      console.warn(
        "[Push] Failed to cancel reminder job during reschedule",
        cancelError
      );
    }
  }

  if (!hasSchedule) {
    await upsertNotificationSettings(
      userId,
      settings.isEnabled,
      settings.reminderTime,
      reminderDays,
      {
        reminderJobId: null,
        reminderScheduleToken: null,
      }
    );
    return;
  }

  const prefs = await getUserPreferencesForUser(userId);
  const nextSchedule = await publishReminderJob({
    appOrigin,
    userId,
    reminderTime: settings.reminderTime,
    reminderDays,
    timeZone: prefs.timeZone,
  });

  await upsertNotificationSettings(
    userId,
    settings.isEnabled,
    settings.reminderTime,
    reminderDays,
    {
      reminderJobId: nextSchedule?.messageId ?? null,
      reminderScheduleToken: nextSchedule?.scheduleToken ?? null,
    }
  );
}
