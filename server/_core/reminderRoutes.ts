import type { Express, Request, Response } from "express";
import { z } from "zod";
import {
  getNotificationSettings,
  getUserPreferencesForUser,
  replaceReminderScheduleState,
} from "../db";
import { ENV } from "./env";
import { sendPushToUser } from "./pushService";
import {
  buildAppOrigin,
  cancelReminderJob,
  isQStashReminderConfigured,
  parseReminderDays,
  publishReminderJob,
} from "./reminderJobs";

const reminderPayloadSchema = z.object({
  userId: z.number().int().positive(),
  scheduleToken: z.string().min(1),
  scheduledFor: z.string().datetime().optional(),
});

function isAuthorizedReminderRequest(req: Request): boolean {
  if (!ENV.reminderWebhookToken) return false;
  const authHeader = req.get("authorization");
  return authHeader === `Bearer ${ENV.reminderWebhookToken}`;
}

export function registerReminderRoutes(app: Express) {
  app.post(
    "/api/internal/reminders/fire",
    async (req: Request, res: Response) => {
      if (!isAuthorizedReminderRequest(req)) {
        res.status(401).json({ error: "Unauthorized reminder request" });
        return;
      }

      const parsed = reminderPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid reminder payload" });
        return;
      }

      const { userId, scheduleToken, scheduledFor } = parsed.data;
      const settings = await getNotificationSettings(userId);
      if (!settings || !settings.isEnabled) {
        res.json({ ok: true, ignored: "notifications-disabled" });
        return;
      }

      if (settings.reminderScheduleToken !== scheduleToken) {
        res.json({ ok: true, ignored: "stale-job" });
        return;
      }

      const reminderDays = parseReminderDays(settings.reminderDays);
      if (!isQStashReminderConfigured() || reminderDays.length === 0) {
        res.json({ ok: true, ignored: "no-future-schedule" });
        return;
      }

      const appOrigin = buildAppOrigin({
        protocol: req.protocol,
        host: req.get("host"),
      });
      const nextBaseline = scheduledFor
        ? new Date(new Date(scheduledFor).getTime() + 1000)
        : new Date(Date.now() + 1000);
      const prefs = await getUserPreferencesForUser(userId);
      const nextSchedule = await publishReminderJob({
        appOrigin,
        userId,
        reminderTime: settings.reminderTime,
        reminderDays,
        timeZone: prefs.timeZone,
        from: nextBaseline,
      });

      if (!nextSchedule) {
        await replaceReminderScheduleState(userId, scheduleToken, {
          reminderJobId: null,
          reminderScheduleToken: null,
        });
        res.json({ ok: true, ignored: "unable-to-schedule-next" });
        return;
      }

      const replaced = await replaceReminderScheduleState(
        userId,
        scheduleToken,
        {
          reminderJobId: nextSchedule.messageId,
          reminderScheduleToken: nextSchedule.scheduleToken,
        }
      );

      if (!replaced) {
        await cancelReminderJob(nextSchedule.messageId);
        res.json({ ok: true, ignored: "schedule-changed" });
        return;
      }

      try {
        const pushResult = await sendPushToUser(userId);
        res.json({
          ok: true,
          scheduledNextAt: nextSchedule.scheduledFor.toISOString(),
          ...pushResult,
        });
      } catch (error) {
        console.warn(
          "[Push] Reminder delivery failed after rescheduling",
          error
        );
        res.json({
          ok: true,
          scheduledNextAt: nextSchedule.scheduledFor.toISOString(),
          sent: 0,
          failed: 1,
        });
      }
    }
  );
}
