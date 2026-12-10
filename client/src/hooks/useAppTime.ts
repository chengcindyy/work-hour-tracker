import { useMemo } from "react";
import { useAppPreferences } from "@/contexts/AppPreferencesContext";
import * as appTime from "@/lib/appTime";

export function useAppTime() {
  const { timeZone } = useAppPreferences();

  return useMemo(
    () => ({
      timeZone,
      todayYmd: () => appTime.todayYmd(timeZone),
      dateToYmd: (d: Date) => appTime.dateToYmd(timeZone, d),
      getCalendarPartsInZone: (d?: Date) =>
        appTime.getCalendarPartsInZone(timeZone, d),
      formatWorkDateSlash: (ymd: string) =>
        appTime.formatWorkDateSlash(timeZone, ymd),
      formatWorkWeekdayLong: (ymd: string) =>
        appTime.formatWorkWeekdayLong(timeZone, ymd),
      formatWorkWeekdayShort: (ymd: string) =>
        appTime.formatWorkWeekdayShort(timeZone, ymd),
      formatPickerDateSlash: (d: Date) =>
        appTime.formatPickerDateSlash(timeZone, d),
      currentMonthPickerRange: () => appTime.currentMonthPickerRange(timeZone),
      monthPickerRangeOffset: (baseYmd: string, monthDelta: number) =>
        appTime.monthPickerRangeOffset(timeZone, baseYmd, monthDelta),
      monthPickerRangeForYearMonth: (year: number, month: number) =>
        appTime.monthPickerRangeForYearMonth(timeZone, year, month),
      ymdToPickerDate: (ymd: string) => appTime.ymdToPickerDate(timeZone, ymd),
      weekRangeForYmd: appTime.weekRangeForYmd,
      addMonthsToYmd: appTime.addMonthsToYmd,
      addDaysToYmd: appTime.addDaysToYmd,
      ymdFromYearMonth: appTime.ymdFromYearMonth,
      todayYmdForExport: () => appTime.todayYmdForExport(timeZone),
    }),
    [timeZone]
  );
}
