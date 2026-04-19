ALTER TABLE "notificationSettings"
ADD COLUMN IF NOT EXISTS "reminderJobId" text;
--> statement-breakpoint
ALTER TABLE "notificationSettings"
ADD COLUMN IF NOT EXISTS "reminderScheduleToken" varchar(128);
