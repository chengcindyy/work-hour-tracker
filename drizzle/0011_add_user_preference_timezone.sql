ALTER TABLE "userPreferences"
ADD COLUMN IF NOT EXISTS "timeZone" varchar(64) DEFAULT 'America/Vancouver' NOT NULL;
