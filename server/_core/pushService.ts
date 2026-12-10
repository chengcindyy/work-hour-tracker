import webPush from "web-push";
import { ENV } from "./env";
import {
  deletePushSubscriptionByEndpoint,
  getPushSubscriptionsByUserId,
  getUserPreferencesForUser,
} from "../db";

/**
 * Reminder notification copy per UI locale. One message is shown per day,
 * rotating through the list. Add a string to a list to add a new message.
 */
const REMINDER_COPY = {
  "zh-TW": {
    title: "工時登記系統",
    messages: [
      "叮咚！下班時間到 🎉 犒賞自己之前，別忘了花 10 秒填個工時喔！",
      "呼～終於忙完了！趁記憶猶新，快來把今天的努力記錄下來吧 📝",
      "快樂下班去！🏃‍♂️ 走之前動動手指登記工時，讓今天完美收尾！",
      "打卡鐘響了！工時登記一下，安心享受你的自由時光吧 🍻",
    ],
  },
  en: {
    title: "Work Hour Tracker",
    messages: [
      "Shift's over 🎉 Take 10 seconds to log your hours before you head out!",
      "Done for the day? Log your hours while they're still fresh 📝",
      "Time to clock out! 🏃‍♂️ A quick tap to log today's hours and you're all set.",
      "That's a wrap! Log your hours, then enjoy your evening 🍻",
    ],
  },
} as const;

export function isPushConfigured(): boolean {
  return !!(ENV.vapidPublicKey && ENV.vapidPrivateKey);
}

function isExpiredSubscriptionError(
  error: unknown
): error is { statusCode: number } {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    (error as { statusCode?: unknown }).statusCode !== undefined &&
    ((error as { statusCode: unknown }).statusCode === 404 ||
      (error as { statusCode: unknown }).statusCode === 410)
  );
}

export async function sendPushToUser(
  userId: number,
  payload: { title?: string; body?: string; tag?: string } = {}
): Promise<{ sent: number; failed: number }> {
  if (!isPushConfigured()) {
    console.warn("[Push] VAPID keys not configured, skipping");
    return { sent: 0, failed: 0 };
  }

  webPush.setVapidDetails(
    "mailto:support@example.com",
    ENV.vapidPublicKey,
    ENV.vapidPrivateKey
  );

  const subscriptions = await getPushSubscriptionsByUserId(userId);
  if (subscriptions.length === 0) return { sent: 0, failed: 0 };

  const { uiLocale } = await getUserPreferencesForUser(userId);
  const copy = uiLocale === "en" ? REMINDER_COPY.en : REMINDER_COPY["zh-TW"];
  const title = payload.title ?? copy.title;
  const body =
    payload.body ??
    copy.messages[Math.floor(Date.now() / 86400000) % copy.messages.length];
  const tag = payload.tag ?? "work-hour-reminder";

  let sent = 0;
  let failed = 0;

  const pushPayload = JSON.stringify({ title, body, tag });

  for (const sub of subscriptions) {
    try {
      await webPush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        pushPayload,
        {
          TTL: 60 * 60 * 24,
        }
      );
      sent++;
    } catch (err) {
      if (isExpiredSubscriptionError(err)) {
        try {
          // 404/410 means the push provider no longer recognizes this subscription.
          await deletePushSubscriptionByEndpoint(userId, sub.endpoint);
        } catch (cleanupError) {
          console.warn(
            "[Push] Failed to delete expired subscription",
            userId,
            cleanupError
          );
        }
      }
      console.warn("[Push] Failed to send to user", userId, err);
      failed++;
    }
  }

  return { sent, failed };
}
