export const ENV = {
  appId: process.env.VITE_APP_ID ?? "work-hour-tracker",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  /** When true, disables the development auto-login so OAuth can be tested */
  disableDevFallback: process.env.DISABLE_DEV_FALLBACK === "true",
  /** VAPID public key, used by PushManager.subscribe in the browser */
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY ?? "",
  /** VAPID private key, used by web-push on the server */
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  /** QStash bearer token for scheduling and cancelling reminder jobs */
  qstashToken: process.env.QSTASH_TOKEN ?? "",
  /** QStash API base URL */
  qstashBaseUrl: process.env.QSTASH_BASE_URL ?? "https://qstash.upstash.io",
  /** Bearer token QStash sends when calling back the internal reminder endpoint */
  reminderWebhookToken: process.env.REMINDER_WEBHOOK_TOKEN ?? "",
  /** Default IANA time zone for reminders and scheduling */
  timeZone: process.env.TZ ?? "America/Los_Angeles",
};
