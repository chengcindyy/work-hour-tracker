import { differenceInCalendarDays } from "date-fns";
import { describe, expect, it } from "vitest";
import {
  findSettlementPeriodForDate,
  getSettlementPeriods,
  type SettlementPeriod,
  type ShopSettlementConfig,
} from "./settlementUtils";

/** Format a Date as YYYY-MM-DD in local time so assertions are timezone-safe. */
function ymd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function ranges(periods: SettlementPeriod[]): string[] {
  return periods.map(p => `${ymd(p.startDate)}..${ymd(p.endDate)}`);
}

function day(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Every calendar day of the year should fall in exactly one period. */
function expectFullCoverage(shop: ShopSettlementConfig, year: number) {
  const periods = getSettlementPeriods(shop, year);
  for (
    let d = new Date(year, 0, 1);
    d.getFullYear() === year;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  ) {
    const matches = periods.filter(
      p =>
        p.startDate.getTime() <= d.getTime() &&
        d.getTime() <= p.endDate.getTime()
    );
    expect(
      matches.length,
      `day ${ymd(d)} should be in exactly one period`
    ).toBe(1);
  }
}

const base: ShopSettlementConfig = {
  settlementType: null,
  settlementDates: null,
  settlementAnchorDate: null,
  settlementCycleDays: null,
};

describe("getSettlementPeriods", () => {
  it("returns no periods when settlement is not configured", () => {
    expect(getSettlementPeriods(base, 2026)).toEqual([]);
  });

  describe("month_end", () => {
    const shop = { ...base, settlementType: "month_end" as const };

    it("creates one period per calendar month", () => {
      const periods = getSettlementPeriods(shop, 2026);
      expect(periods).toHaveLength(12);
      expect(ranges(periods)[0]).toBe("2026-01-01..2026-01-31");
      expect(ranges(periods)[11]).toBe("2026-12-01..2026-12-31");
    });

    it("handles February in a leap year", () => {
      expect(ranges(getSettlementPeriods(shop, 2028))[1]).toBe(
        "2028-02-01..2028-02-29"
      );
    });

    it("covers every day of the year", () => {
      expectFullCoverage(shop, 2026);
    });
  });

  describe("fixed_dates", () => {
    const shop = {
      ...base,
      settlementType: "fixed_dates" as const,
      settlementDates: "[8,23]",
    };

    it("splits each month at the settlement days", () => {
      const r = ranges(getSettlementPeriods(shop, 2026));
      expect(r).toContain("2025-12-24..2026-01-08");
      expect(r).toContain("2026-01-09..2026-01-23");
      expect(r).toContain("2026-01-24..2026-02-08");
    });

    it("includes the period that starts in late December and ends next January", () => {
      const last = getSettlementPeriods(shop, 2026).at(-1)!;
      expect(ranges([last])[0]).toBe("2026-12-24..2027-01-08");
      expect(last.label).toBe("2026/12/24 - 2027/1/8");
    });

    it("caps settlement day 31 to the last day of shorter months", () => {
      const r = ranges(
        getSettlementPeriods({ ...shop, settlementDates: "[15,31]" }, 2026)
      );
      expect(r).toContain("2026-02-16..2026-02-28");
      expect(r).toContain("2026-03-01..2026-03-15");
    });

    it("ignores invalid settlement days and malformed JSON", () => {
      expect(
        getSettlementPeriods({ ...shop, settlementDates: "[0, 40]" }, 2026)
      ).toEqual([]);
      expect(
        getSettlementPeriods({ ...shop, settlementDates: "not json" }, 2026)
      ).toEqual([]);
    });

    it("sorts unsorted settlement days", () => {
      expect(
        getSettlementPeriods({ ...shop, settlementDates: "[23,8]" }, 2026)
      ).toEqual(getSettlementPeriods(shop, 2026));
    });

    it("covers every day of the year", () => {
      expectFullCoverage(shop, 2026);
      expectFullCoverage({ ...shop, settlementDates: "[15,31]" }, 2028);
    });
  });

  describe("cycle", () => {
    const shop = {
      ...base,
      settlementType: "cycle" as const,
      settlementAnchorDate: "2026-01-05",
      settlementCycleDays: 14,
    };

    it("creates fixed-length periods from the anchor date", () => {
      const r = ranges(getSettlementPeriods(shop, 2026));
      expect(r).toContain("2026-01-05..2026-01-18");
      expect(r).toContain("2026-01-19..2026-02-01");
    });

    it("lists a period that spans New Year in full in both years", () => {
      const endOf2026 = getSettlementPeriods(shop, 2026).at(-1)!;
      const startOf2027 = getSettlementPeriods(shop, 2027)[0];
      expect(ranges([endOf2026, startOf2027])).toEqual([
        "2026-12-21..2027-01-03",
        "2026-12-21..2027-01-03",
      ]);
      expect(endOf2026.label).toBe("2026/12/21 - 2027/1/3");
    });

    it("keeps every period at the full cycle length", () => {
      for (const year of [2025, 2026, 2027]) {
        for (const p of getSettlementPeriods(shop, year)) {
          expect(differenceInCalendarDays(p.endDate, p.startDate)).toBe(13);
        }
      }
    });

    it("shows the year once in labels within one year", () => {
      expect(getSettlementPeriods(shop, 2026)[1].label).toBe("2026/1/5 - 1/18");
    });

    it("works for years before the anchor date", () => {
      const r = ranges(getSettlementPeriods(shop, 2025));
      expect(r.at(-1)).toBe("2025-12-22..2026-01-04");
    });

    it("returns nothing for an invalid anchor date", () => {
      expect(
        getSettlementPeriods(
          { ...shop, settlementAnchorDate: "not-a-date" },
          2026
        )
      ).toEqual([]);
    });

    it("clamps cycle length to 1–31 days", () => {
      const periods = getSettlementPeriods(
        { ...shop, settlementCycleDays: 100 },
        2026
      );
      expect(ranges(periods)).toContain("2026-01-05..2026-02-04");
    });

    it("covers every day of the year, across daylight saving changes", () => {
      expectFullCoverage(shop, 2026);
      expectFullCoverage(
        { ...shop, settlementCycleDays: 7, settlementAnchorDate: "2026-03-09" },
        2026
      );
    });
  });
});

describe("findSettlementPeriodForDate", () => {
  const shop: ShopSettlementConfig = {
    ...base,
    settlementType: "fixed_dates",
    settlementDates: "[8,23]",
  };

  it("finds the period containing a date", () => {
    const period = findSettlementPeriodForDate(shop, day("2026-05-15"));
    expect(period && ranges([period])[0]).toBe("2026-05-09..2026-05-23");
  });

  it("includes both boundary days", () => {
    expect(findSettlementPeriodForDate(shop, day("2026-05-09"))).not.toBeNull();
    expect(findSettlementPeriodForDate(shop, day("2026-05-23"))).not.toBeNull();
  });

  it("finds a period for dates after the last December settlement day", () => {
    const period = findSettlementPeriodForDate(shop, day("2026-12-28"));
    expect(period && ranges([period])[0]).toBe("2026-12-24..2027-01-08");
  });

  it("returns null when settlement is not configured", () => {
    expect(findSettlementPeriodForDate(base, day("2026-05-15"))).toBeNull();
  });
});
