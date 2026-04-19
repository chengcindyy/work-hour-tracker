export const ENV = {
  appId: process.env.VITE_APP_ID ?? "work-hour-tracker",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  /** 設為 true 時停用 dev 自動登入，方便測試 OAuth */
  disableDevFallback: process.env.DISABLE_DEV_FALLBACK === "true",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  /** VAPID 公鑰，用於前端 PushManager.subscribe */
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY ?? "",
  /** VAPID 私鑰，用於後端 web-push 發送 */
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  /** QStash bearer token，用於建立/取消延遲提醒任務 */
  qstashToken: process.env.QSTASH_TOKEN ?? "",
  /** QStash API base URL */
  qstashBaseUrl: process.env.QSTASH_BASE_URL ?? "https://qstash.upstash.io",
  /** QStash 回打 internal endpoint 時附帶的 bearer token */
  reminderWebhookToken: process.env.REMINDER_WEBHOOK_TOKEN ?? "",
  /** 提醒時間與排程使用的 IANA 時區 */
  timeZone: process.env.TZ ?? "America/Los_Angeles",
};
