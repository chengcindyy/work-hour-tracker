/**
 * Settlement period calculations
 * Supports three modes: fixed_dates, month_end, cycle
 */

import {
  addDays,
  differenceInCalendarDays,
  isWithinInterval,
  format,
  lastDayOfMonth,
} from "date-fns";
import { zhTW } from "date-fns/locale";

/** Parse YYYY-MM-DD as a local date (parseISO would shift it via UTC) */
function parseDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export type SettlementType = "fixed_dates" | "month_end" | "cycle" | null;

export interface SettlementPeriod {
  startDate: Date;
  endDate: Date;
  label: string;
}

export interface ShopSettlementConfig {
  settlementType: SettlementType;
  settlementDates: string | null; // JSON "[8,23]"
  settlementAnchorDate: string | null; // "YYYY-MM-DD"
  settlementCycleDays: number | null;
}

function parseSettlementDates(settlementDates: string | null): number[] {
  if (!settlementDates) return [];
  try {
    const arr = JSON.parse(settlementDates) as number[];
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(n => typeof n === "number" && n >= 1 && n <= 31)
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

/**
 * Periods for fixed settlement days.
 * e.g. [8, 23] gives the 9th–23rd and the 24th–8th of the next month.
 */
function getFixedDatesPeriods(
  dates: number[],
  year: number
): SettlementPeriod[] {
  if (dates.length === 0) return [];

  const periods: SettlementPeriod[] = [];

  // Go one month past December (month 13) to include the period that runs from
  // the last December settlement day into next January
  for (let month = 1; month <= 13; month++) {
    for (let i = 0; i < dates.length; i++) {
      const currDay = dates[i];
      const prevDay = dates[(i - 1 + dates.length) % dates.length];

      let startDate: Date;
      let endDate: Date;

      const lastDayOfCurrMonth = lastDayOfMonth(
        new Date(year, month - 1, 1)
      ).getDate();
      const effectiveEndDay = Math.min(currDay, lastDayOfCurrMonth);

      if (i === 0) {
        // First settlement day: from the day after last month's final settlement day
        const prevMonth = month === 1 ? 12 : month - 1;
        const prevYear = month === 1 ? year - 1 : year;
        const prevMonthLastDay = lastDayOfMonth(
          new Date(prevYear, prevMonth - 1, 1)
        ).getDate();
        const prevDayCapped = Math.min(
          dates[dates.length - 1],
          prevMonthLastDay
        );
        const prevMonthLastSettlement = new Date(
          prevYear,
          prevMonth - 1,
          prevDayCapped
        );
        startDate = addDays(prevMonthLastSettlement, 1);
        endDate = new Date(year, month - 1, effectiveEndDay);
      } else {
        startDate = new Date(year, month - 1, prevDay + 1);
        endDate = new Date(year, month - 1, effectiveEndDay);
      }

      // Safety check: skip if capping moved endDate into another month (shouldn't happen with effectiveEndDay)
      if (i === 0 && endDate.getMonth() !== (month - 1) % 12) continue;

      periods.push({
        startDate,
        endDate,
        label: `${format(startDate, "M/d", { locale: zhTW })} - ${format(endDate, "M/d", { locale: zhTW })}`,
      });
    }
  }

  return periods
    .filter(
      p =>
        p.startDate.getFullYear() === year || p.endDate.getFullYear() === year
    )
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
}

/**
 * Periods for month-end settlement.
 */
function getMonthEndPeriods(year: number): SettlementPeriod[] {
  const periods: SettlementPeriod[] = [];

  for (let month = 1; month <= 12; month++) {
    const startDate = new Date(year, month - 1, 1);
    const endDate = lastDayOfMonth(startDate);

    periods.push({
      startDate,
      endDate,
      label: `${format(startDate, "yyyy/M/d", { locale: zhTW })} - ${format(endDate, "M/d", { locale: zhTW })}`,
    });
  }

  return periods;
}

/**
 * Periods for cycle settlement:
 * one period every cycleDays days, counted from anchorDate.
 */
function getCyclePeriods(
  anchorDateStr: string,
  cycleDays: number,
  year: number
): SettlementPeriod[] {
  const anchorDate = parseDateOnly(anchorDateStr);
  if (isNaN(anchorDate.getTime())) return [];

  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31);

  const periods: SettlementPeriod[] = [];

  // Cycles repeat in both directions from the anchor: find the start of the
  // period containing Jan 1 (which may be in the previous year).
  // Count calendar days rather than milliseconds so DST doesn't skew the result.
  const offsetDays = differenceInCalendarDays(yearStart, anchorDate);
  let currentStart = addDays(
    anchorDate,
    Math.floor(offsetDays / cycleDays) * cycleDays
  );

  // Generate periods from currentStart until past yearEnd
  while (currentStart <= yearEnd) {
    const currentEnd = addDays(currentStart, cycleDays - 1);

    // Clip each period to the target year
    const periodStart = currentStart < yearStart ? yearStart : currentStart;
    const periodEnd = currentEnd > yearEnd ? yearEnd : currentEnd;

    if (periodStart <= periodEnd) {
      periods.push({
        startDate: new Date(periodStart),
        endDate: new Date(periodEnd),
        label: `${format(periodStart, "M/d", { locale: zhTW })} - ${format(periodEnd, "M/d", { locale: zhTW })}`,
      });
    }

    currentStart = addDays(currentStart, cycleDays);
  }

  return periods.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
}

/**
 * All settlement periods for a shop in a given year.
 */
export function getSettlementPeriods(
  shop: ShopSettlementConfig,
  year: number
): SettlementPeriod[] {
  if (!shop.settlementType) return [];

  switch (shop.settlementType) {
    case "fixed_dates": {
      const dates = parseSettlementDates(shop.settlementDates);
      if (dates.length === 0) return [];
      return getFixedDatesPeriods(dates, year);
    }
    case "month_end":
      return getMonthEndPeriods(year);
    case "cycle": {
      if (!shop.settlementAnchorDate || !shop.settlementCycleDays) return [];
      const cycleDays = Math.max(1, Math.min(31, shop.settlementCycleDays));
      return getCyclePeriods(shop.settlementAnchorDate, cycleDays, year);
    }
    default:
      return [];
  }
}

/**
 * The settlement period containing a date, or null.
 */
export function findSettlementPeriodForDate(
  shop: ShopSettlementConfig,
  date: Date
): SettlementPeriod | null {
  const year = date.getFullYear();
  const periods = getSettlementPeriods(shop, year);

  for (const period of periods) {
    if (
      isWithinInterval(date, { start: period.startDate, end: period.endDate })
    ) {
      return period;
    }
  }

  return null;
}
