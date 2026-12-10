import {
  serial,
  integer,
  pgTable,
  text,
  timestamp,
  varchar,
  numeric,
  date,
  boolean,
} from "drizzle-orm/pg-core";

/**
 * Core user table backing auth flow.
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: text("role").notNull().default("user"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Workers (members): one signed-in user can manage several members
 */
export const workers = pgTable("workers", {
  id: serial("id").primaryKey(),
  ownerUserId: integer("ownerUserId")
    .notNull()
    .references(() => users.id),
  name: varchar("name", { length: 255 }).notNull(), // Member name (e.g. self, spouse)
  isActive: boolean("isActive").default(true).notNull(), // Active flag
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Worker = typeof workers.$inferSelect;
export type InsertWorker = typeof workers.$inferInsert;

/**
 * Shops: the places a member works (each member has their own list)
 */
export const shops = pgTable("shops", {
  id: serial("id").primaryKey(),
  userId: serial("userId").notNull(), // FK to users (account owner)
  workerId: integer("workerId")
    .notNull()
    .references(() => workers.id), // FK to workers (member this shop belongs to)
  name: varchar("name", { length: 255 }).notNull(), // Shop name
  description: text("description"), // Shop description
  payType: varchar("payType", { length: 32 }).notNull().default("hourly"), // Pay model: hourly | commission
  shopCommissionRate: numeric("shopCommissionRate", { precision: 5, scale: 4 }), // Shop's commission rate (0–1), commission pay only
  settlementType: varchar("settlementType", { length: 32 }), // "fixed_dates" | "month_end" | "cycle" | null
  settlementDates: varchar("settlementDates", { length: 64 }), // JSON array, e.g. "[8,23]"
  settlementAnchorDate: date("settlementAnchorDate"), // Anchor date for cycle settlement
  settlementCycleDays: integer("settlementCycleDays"), // Cycle length in days, e.g. 14
  isActive: boolean("isActive").default(true).notNull(), // Active flag
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Shop = typeof shops.$inferSelect;
export type InsertShop = typeof shops.$inferInsert;

/**
 * Service types: each shop can have several, each with its own hourly rate
 */
export const serviceTypes = pgTable("serviceTypes", {
  id: serial("id").primaryKey(),
  shopId: serial("shopId").notNull(), // FK to shops
  workerId: integer("workerId")
    .notNull()
    .references(() => workers.id), // FK to workers (member)
  name: varchar("name", { length: 255 }).notNull(), // Service type name (e.g. foot massage, body massage)
  hourlyPay: numeric("hourlyPay", { precision: 10, scale: 2 }).notNull(), // Hourly pay
  description: text("description"), // Description
  isActive: boolean("isActive").default(true).notNull(), // Active flag
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type ServiceType = typeof serviceTypes.$inferSelect;
export type InsertServiceType = typeof serviceTypes.$inferInsert;

/**
 * Work records: one entry per shift
 */
export const workRecords = pgTable("workRecords", {
  id: serial("id").primaryKey(),
  userId: serial("userId").notNull(), // FK to users (data owner)
  workerId: integer("workerId")
    .notNull()
    .references(() => workers.id), // FK to workers (who did the work)
  shopId: serial("shopId").notNull(), // FK to shops
  serviceTypeId: integer("serviceTypeId").references(() => serviceTypes.id), // Commission pay or legacy rows; hourly pay uses line items
  workDate: date("workDate").notNull(), // Work date
  hours: numeric("hours", { precision: 10, scale: 2 }), // Commission pay or legacy rows; hourly pay uses line items
  cashTips: numeric("cashTips", { precision: 10, scale: 2 })
    .default("0")
    .notNull(), // Cash tips
  cardTips: numeric("cardTips", { precision: 10, scale: 2 })
    .default("0")
    .notNull(), // Card tips
  hourlyPay: numeric("hourlyPay", { precision: 10, scale: 2 }), // Commission pay or legacy rows; hourly pay uses line items
  serviceAmount: numeric("serviceAmount", { precision: 10, scale: 2 }), // Service total (commission pay)
  shopCommissionAmount: numeric("shopCommissionAmount", {
    precision: 10,
    scale: 2,
  }), // Shop's commission amount (commission pay)
  totalEarnings: numeric("totalEarnings", {
    precision: 10,
    scale: 2,
  }).notNull(), // Total earnings
  notes: text("notes"), // Notes
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type WorkRecord = typeof workRecords.$inferSelect;
export type InsertWorkRecord = typeof workRecords.$inferInsert;

/**
 * Work record line items: hourly shifts can have several services, each with its own rate and hours
 */
export const workRecordLineItems = pgTable("workRecordLineItems", {
  id: serial("id").primaryKey(),
  workRecordId: integer("workRecordId")
    .notNull()
    .references(() => workRecords.id, { onDelete: "cascade" }),
  serviceTypeId: integer("serviceTypeId")
    .notNull()
    .references(() => serviceTypes.id),
  hours: numeric("hours", { precision: 10, scale: 2 }).notNull(),
  hourlyPay: numeric("hourlyPay", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type WorkRecordLineItem = typeof workRecordLineItems.$inferSelect;
export type InsertWorkRecordLineItem = typeof workRecordLineItems.$inferInsert;

/**
 * Notification settings: each user's reminder schedule
 */
export const notificationSettings = pgTable("notificationSettings", {
  id: serial("id").primaryKey(),
  userId: serial("userId").notNull().unique(), // FK to users
  isEnabled: boolean("isEnabled").default(true).notNull(), // Reminders enabled
  reminderTime: varchar("reminderTime", { length: 5 }).notNull(), // Reminder time (HH:mm)
  reminderDays: varchar("reminderDays", { length: 255 }).notNull(), // Reminder days (JSON: [0,1,2,3,4,5,6] = Sunday to Saturday)
  reminderJobId: text("reminderJobId"), // QStash message id, used to cancel the previous schedule
  reminderScheduleToken: varchar("reminderScheduleToken", { length: 128 }), // Guards against duplicate pushes from stale jobs
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type NotificationSetting = typeof notificationSettings.$inferSelect;
export type InsertNotificationSetting =
  typeof notificationSettings.$inferInsert;

/**
 * Web Push subscriptions: one per user device
 */
export const pushSubscriptions = pgTable("pushSubscriptions", {
  id: serial("id").primaryKey(),
  userId: integer("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type InsertPushSubscription = typeof pushSubscriptions.$inferInsert;

/**
 * Account-level UI preferences: language and display currency (synced across devices)
 */
export const userPreferences = pgTable("userPreferences", {
  id: serial("id").primaryKey(),
  userId: integer("userId")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  uiLocale: varchar("uiLocale", { length: 16 }).notNull().default("zh-TW"),
  currencyCode: varchar("currencyCode", { length: 8 }).notNull().default("CAD"),
  /** IANA time zone for the business calendar and reminder scheduling */
  timeZone: varchar("timeZone", { length: 64 })
    .notNull()
    .default("America/Vancouver"),
  defaultWorkerId: integer("defaultWorkerId").references(() => workers.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type UserPreferenceRow = typeof userPreferences.$inferSelect;
export type InsertUserPreferenceRow = typeof userPreferences.$inferInsert;
