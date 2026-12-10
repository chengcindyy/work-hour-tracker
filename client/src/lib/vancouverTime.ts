/**
 * @deprecated Use `@/hooks/useAppTime` or `@/lib/appTime` instead.
 * Kept so older imports don't break; defaults to America/Vancouver.
 */
import { DEFAULT_USER_TIME_ZONE } from "@shared/timeZones";
import * as appTime from "./appTime";

export const APP_TIME_ZONE = DEFAULT_USER_TIME_ZONE;

export const getCalendarPartsInZone = (date?: Date) =>
  appTime.getCalendarPartsInZone(DEFAULT_USER_TIME_ZONE, date);
export const dateToYmdInVancouver = (d: Date) =>
  appTime.dateToYmd(DEFAULT_USER_TIME_ZONE, d);
export const vancouverTodayYmd = () => appTime.todayYmd(DEFAULT_USER_TIME_ZONE);
export const formatWorkDateSlash = (ymd: string) =>
  appTime.formatWorkDateSlash(DEFAULT_USER_TIME_ZONE, ymd);
export const formatWorkWeekdayLong = (ymd: string) =>
  appTime.formatWorkWeekdayLong(DEFAULT_USER_TIME_ZONE, ymd);
export const formatWorkWeekdayShort = (ymd: string) =>
  appTime.formatWorkWeekdayShort(DEFAULT_USER_TIME_ZONE, ymd);
export const formatPickerDateSlash = (d: Date) =>
  appTime.formatPickerDateSlash(DEFAULT_USER_TIME_ZONE, d);
export const vancouverCurrentMonthPickerRange = () =>
  appTime.currentMonthPickerRange(DEFAULT_USER_TIME_ZONE);
export const vancouverMonthPickerRangeOffset = (
  baseYmd: string,
  monthDelta: number
) =>
  appTime.monthPickerRangeOffset(DEFAULT_USER_TIME_ZONE, baseYmd, monthDelta);
export const ymdToPickerDate = (ymd: string) =>
  appTime.ymdToPickerDate(DEFAULT_USER_TIME_ZONE, ymd);
export const weekRangeForYmd = appTime.weekRangeForYmd;
export const addMonthsToYmd = appTime.addMonthsToYmd;
export const addDaysToYmd = appTime.addDaysToYmd;
export const ymdFromYearMonth = appTime.ymdFromYearMonth;
