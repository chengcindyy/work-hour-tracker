/** Account preference: IANA time zone (business calendar and reminder scheduling) */

export const SUPPORTED_USER_TIME_ZONES = [
  "America/Vancouver",
  "America/Edmonton",
  "America/Winnipeg",
  "America/Toronto",
  "America/Halifax",
  "America/St_Johns",
  "Asia/Taipei",
  "Australia/Perth",
  "Australia/Darwin",
  "Australia/Adelaide",
  "Australia/Brisbane",
  "Australia/Sydney",
  "Australia/Melbourne",
  "Pacific/Auckland",
] as const;

export type UserTimeZone = (typeof SUPPORTED_USER_TIME_ZONES)[number];

export const DEFAULT_USER_TIME_ZONE: UserTimeZone = "America/Vancouver";

export const USER_TIMEZONE_GROUPS: ReadonlyArray<{
  groupKey: "canada" | "taiwan" | "australia" | "newZealand";
  zones: readonly UserTimeZone[];
}> = [
  {
    groupKey: "canada",
    zones: [
      "America/Vancouver",
      "America/Edmonton",
      "America/Winnipeg",
      "America/Toronto",
      "America/Halifax",
      "America/St_Johns",
    ],
  },
  {
    groupKey: "taiwan",
    zones: ["Asia/Taipei"],
  },
  {
    groupKey: "australia",
    zones: [
      "Australia/Perth",
      "Australia/Darwin",
      "Australia/Adelaide",
      "Australia/Brisbane",
      "Australia/Sydney",
      "Australia/Melbourne",
    ],
  },
  {
    groupKey: "newZealand",
    zones: ["Pacific/Auckland"],
  },
];

export function isSupportedUserTimeZone(value: string): value is UserTimeZone {
  return (SUPPORTED_USER_TIME_ZONES as readonly string[]).includes(value);
}

export function parseUserTimeZone(raw: string): UserTimeZone {
  return isSupportedUserTimeZone(raw) ? raw : DEFAULT_USER_TIME_ZONE;
}

/** UTC offset label, e.g. (UTC+8), (UTC-3:30) */
export function formatUtcOffsetLabel(
  timeZone: string,
  at: Date = new Date()
): string {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  });
  const part = formatter
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  if (!part) return "";
  const normalized = part.replace(/^GMT/i, "UTC");
  return `(${normalized})`;
}

/** Today's business date as yyyy-MM-dd */
export function getTodayYmdInTimeZone(timeZone: string): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(new Date());
  const year = parts.find((p) => p.type === "year")?.value ?? "0000";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/** i18n key for a city name: Asia/Taipei → Asia_Taipei */
export function timeZoneCityI18nKey(iana: UserTimeZone): string {
  return iana.replace(/\//g, "_");
}
