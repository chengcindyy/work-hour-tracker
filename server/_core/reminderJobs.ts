import axios from "axios";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { DEFAULT_USER_TIME_ZONE } from "@shared/timeZones";
import { ENV } from "./env";

export type ReminderScheduleResult = {
  messageId: string;
  scheduleToken: string;
  scheduledFor: Date;
};

export function isQStashReminderConfigured(): boolean {
  return Boolean(ENV.qstashToken && ENV.reminderWebhookToken);
}

export function buildAppOrigin(input: {
  protocol?: string | null;
  host?: string | null;
}): string {
  const protocol = input.protocol || "https";
  const host = input.host || "localhost:3000";
  return `${protocol}://${host}`;
}

export function isLoopbackAppOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
    );
  } catch {
    return false;
  }
}

export function parseReminderDays(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (day): day is number => Number.isInteger(day) && day >= 0 && day <= 6
      )
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

function normalizeReminderDays(reminderDays: number[]): number[] {
  return Array.from(
    new Set(
      reminderDays.filter(day => Number.isInteger(day) && day >= 0 && day <= 6)
    )
  ).sort((a, b) => a - b);
}

export function computeNextReminderAt(input: {
  reminderTime: string;
  reminderDays: number[];
  timeZone?: string;
  from?: Date;
}): Date | null {
  const reminderDays = normalizeReminderDays(input.reminderDays);
  if (reminderDays.length === 0) return null;

  const [hour, minute] = input.reminderTime.split(":").map(Number);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const timeZone = input.timeZone ?? DEFAULT_USER_TIME_ZONE;
  const baseline = input.from ?? new Date();
  const zonedBaseline = toZonedTime(baseline, timeZone);

  for (let offset = 0; offset < 14; offset++) {
    const candidate = new Date(zonedBaseline.getTime());
    candidate.setDate(zonedBaseline.getDate() + offset);
    candidate.setHours(hour, minute, 0, 0);

    if (!reminderDays.includes(candidate.getDay())) continue;
    if (candidate <= zonedBaseline) continue;

    return fromZonedTime(candidate, timeZone);
  }

  return null;
}

export async function publishReminderJob(input: {
  appOrigin: string;
  userId: number;
  reminderTime: string;
  reminderDays: number[];
  timeZone: string;
  from?: Date;
}): Promise<ReminderScheduleResult | null> {
  if (!isQStashReminderConfigured()) return null;

  const scheduledFor = computeNextReminderAt({
    reminderTime: input.reminderTime,
    reminderDays: input.reminderDays,
    timeZone: input.timeZone,
    from: input.from,
  });
  if (!scheduledFor) return null;

  const scheduleToken = crypto.randomUUID();
  const callbackUrl = `${input.appOrigin}/api/internal/reminders/fire`;
  const publishUrl = `${ENV.qstashBaseUrl}/v2/publish/${callbackUrl}`;

  let response;
  try {
    response = await axios.post<{ messageId?: string }>(
      publishUrl,
      {
        userId: input.userId,
        scheduleToken,
        scheduledFor: scheduledFor.toISOString(),
      },
      {
        headers: {
          Authorization: `Bearer ${ENV.qstashToken}`,
          "Content-Type": "application/json",
          "Upstash-Method": "POST",
          "Upstash-Not-Before": String(
            Math.floor(scheduledFor.getTime() / 1000)
          ),
          "Upstash-Forward-Authorization": `Bearer ${ENV.reminderWebhookToken}`,
        },
      }
    );
  } catch (error) {
    throw error;
  }

  const messageId = response.data?.messageId;
  if (!messageId) {
    throw new Error("QStash publish succeeded without messageId");
  }

  return {
    messageId,
    scheduleToken,
    scheduledFor,
  };
}

export async function cancelReminderJob(
  messageId?: string | null
): Promise<void> {
  if (!messageId || !isQStashReminderConfigured()) return;

  try {
    await axios.delete(`${ENV.qstashBaseUrl}/v2/messages/${messageId}`, {
      headers: {
        Authorization: `Bearer ${ENV.qstashToken}`,
      },
    });
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      return;
    }
    throw error;
  }
}
