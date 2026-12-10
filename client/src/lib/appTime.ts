import i18n from "@/i18n/config";
import { dateFnsLocaleForLng } from "@/i18n/dateLocale";
import { formatInTimeZone, toDate } from "date-fns-tz";

function activeDateLocale() {
  return dateFnsLocaleForLng(i18n.language);
}

function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

function parseYmdParts(ymd: string): {
  year: number;
  month: number;
  day: number;
} {
  const [year, month, day] = ymd.split("-").map(part => parseInt(part, 10));
  return { year, month, day };
}

function ymdToUtcDate(ymd: string): Date {
  const { year, month, day } = parseYmdParts(ymd);
  return new Date(Date.UTC(year, month - 1, day));
}

function utcDateToYmd(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function getCalendarPartsInZone(
  timeZone: string,
  date: Date = new Date()
): { year: number; month: number; day: number } {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = dtf.formatToParts(date);
  const y = parseInt(parts.find(p => p.type === "year")!.value, 10);
  const m = parseInt(parts.find(p => p.type === "month")!.value, 10);
  const d = parseInt(parts.find(p => p.type === "day")!.value, 10);
  return { year: y, month: m, day: d };
}

/** Convert a date-picker `Date` to yyyy-MM-dd in the given time zone (for the API / storage). */
export function dateToYmd(timeZone: string, d: Date): string {
  return formatInTimeZone(d, timeZone, "yyyy-MM-dd");
}

/** Today's date as yyyy-MM-dd in the given time zone. */
export function todayYmd(timeZone: string): string {
  const { year, month, day } = getCalendarPartsInZone(timeZone);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function ymdFromYearMonth(
  year: number,
  month: number,
  day: number = 1
): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function addDaysToYmd(ymd: string, deltaDays: number): string {
  const date = ymdToUtcDate(ymd);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return utcDateToYmd(date);
}

export function addMonthsToYmd(ymd: string, deltaMonths: number): string {
  const { year, month } = parseYmdParts(ymd);
  let targetYear = year;
  let targetMonth = month + deltaMonths;

  while (targetMonth > 12) {
    targetMonth -= 12;
    targetYear += 1;
  }

  while (targetMonth < 1) {
    targetMonth += 12;
    targetYear -= 1;
  }

  return ymdFromYearMonth(targetYear, targetMonth, 1);
}

export function monthStartForYmd(ymd: string): string {
  const { year, month } = parseYmdParts(ymd);
  return ymdFromYearMonth(year, month, 1);
}

export function weekRangeForYmd(ymd: string): {
  startDate: string;
  endDate: string;
} {
  const weekday = ymdToUtcDate(ymd).getUTCDay();
  const startDate = addDaysToYmd(ymd, -weekday);
  return {
    startDate,
    endDate: addDaysToYmd(startDate, 6),
  };
}

/** Start of a stored workDate (yyyy-MM-dd) in the given time zone, for formatting. */
export function instantForWorkDateYmd(timeZone: string, ymd: string): Date {
  return toDate(`${ymd} 00:00:00`, { timeZone });
}

/** Cards / lists: yyyy/MM/dd */
export function formatWorkDateSlash(timeZone: string, ymd: string): string {
  if (!ymd) return "";
  return formatInTimeZone(
    instantForWorkDateYmd(timeZone, ymd),
    timeZone,
    "yyyy/MM/dd",
    {
      locale: activeDateLocale(),
    }
  );
}

/** Full weekday name */
export function formatWorkWeekdayLong(timeZone: string, ymd: string): string {
  if (!ymd) return "";
  return formatInTimeZone(
    instantForWorkDateYmd(timeZone, ymd),
    timeZone,
    "EEEE",
    {
      locale: activeDateLocale(),
    }
  );
}

export function formatWorkWeekdayShort(timeZone: string, ymd: string): string {
  if (!ymd) return "";
  return formatInTimeZone(
    instantForWorkDateYmd(timeZone, ymd),
    timeZone,
    "EEE",
    {
      locale: activeDateLocale(),
    }
  );
}

/** `Date` for the calendar component, anchored at noon in the time zone to avoid DST shifts. */
export function ymdToPickerDate(timeZone: string, ymd: string): Date {
  return toDate(`${ymd} 12:00:00`, { timeZone });
}

/** First to last day of the current month in the time zone (range picker default). */
export function currentMonthPickerRange(timeZone: string): {
  from: Date;
  to: Date;
} {
  const { year, month } = getCalendarPartsInZone(timeZone);
  return monthPickerRangeForYearMonth(timeZone, year, month);
}

export function monthPickerRangeForYearMonth(
  timeZone: string,
  year: number,
  month: number
): { from: Date; to: Date } {
  const fromYmd = `${year}-${pad2(month)}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const toYmd = `${year}-${pad2(month)}-${pad2(lastDay)}`;
  return {
    from: ymdToPickerDate(timeZone, fromYmd),
    to: ymdToPickerDate(timeZone, toYmd),
  };
}

/** Picker range for the month that is N months from the given yyyy-MM-dd. */
export function monthPickerRangeOffset(
  timeZone: string,
  baseYmd: string,
  monthDelta: number
): { from: Date; to: Date } {
  const [ys, ms] = baseYmd.split("-");
  let y = parseInt(ys, 10);
  let m = parseInt(ms, 10) + monthDelta;
  while (m > 12) {
    m -= 12;
    y += 1;
  }
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  return monthPickerRangeForYearMonth(timeZone, y, m);
}

/** yyyy/MM/dd shown on filter buttons */
export function formatPickerDateSlash(timeZone: string, d: Date): string {
  return formatInTimeZone(d, timeZone, "yyyy/MM/dd", {
    locale: activeDateLocale(),
  });
}

/** Today in the user's time zone, for CSV file names etc. */
export function todayYmdForExport(timeZone: string): string {
  return todayYmd(timeZone);
}
