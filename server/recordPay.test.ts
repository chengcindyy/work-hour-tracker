import { describe, expect, it } from "vitest";
import {
  calculateCommissionPay,
  getOriginalHourlyPay,
} from "@shared/recordPay";

describe("getOriginalHourlyPay", () => {
  const record = {
    serviceTypeId: null,
    hourlyPay: null,
    lineItems: [
      { serviceTypeId: 1, hourlyPay: 30 },
      { serviceTypeId: 2, hourlyPay: "25.50" },
    ],
  };

  it("returns the rate each service was logged with", () => {
    expect(getOriginalHourlyPay(record, 1)).toBe(30);
    expect(getOriginalHourlyPay(record, 2)).toBe(25.5);
  });

  it("returns null for services not on the record and for new records", () => {
    expect(getOriginalHourlyPay(record, 3)).toBeNull();
    expect(getOriginalHourlyPay(null, 1)).toBeNull();
  });

  it("supports legacy records without line items", () => {
    const legacy = { serviceTypeId: 1, hourlyPay: "28.00" };
    expect(getOriginalHourlyPay(legacy, 1)).toBe(28);
    expect(getOriginalHourlyPay(legacy, 2)).toBeNull();
  });
});

describe("calculateCommissionPay", () => {
  // Logged at 40%, with $15 in tips
  const record = {
    shopId: 7,
    serviceAmount: "100.00",
    shopCommissionAmount: "40.00",
    totalEarnings: "75.00",
    cashTips: "10.00",
    cardTips: "5.00",
  };

  it("uses the current rate for new records", () => {
    const pay = calculateCommissionPay({
      shopId: 7,
      serviceAmount: 100,
      currentRate: 0.5,
    });
    expect(pay).toEqual({ shopCommissionAmount: 50, earningsBeforeTips: 50 });
  });

  it("keeps saved figures when the amount is unchanged", () => {
    const pay = calculateCommissionPay({
      record,
      shopId: 7,
      serviceAmount: 100,
      currentRate: 0.5,
    });
    expect(pay).toEqual({ shopCommissionAmount: 40, earningsBeforeTips: 60 });
  });

  it("applies the original rate when the amount changes", () => {
    const pay = calculateCommissionPay({
      record,
      shopId: 7,
      serviceAmount: 200,
      currentRate: 0.5,
    });
    expect(pay.shopCommissionAmount).toBeCloseTo(80);
    expect(pay.earningsBeforeTips).toBeCloseTo(120);
  });

  it("recovers the original rate from a commission rounded to cents", () => {
    const pay = calculateCommissionPay({
      record: {
        ...record,
        serviceAmount: "33.33",
        shopCommissionAmount: "13.33",
        totalEarnings: "35.00",
      },
      shopId: 7,
      serviceAmount: 1000,
      currentRate: 0.5,
    });
    expect(pay.shopCommissionAmount).toBeCloseTo(400);
  });

  it("keeps a 0% commission", () => {
    const pay = calculateCommissionPay({
      record: { ...record, shopCommissionAmount: "0.00" },
      shopId: 7,
      serviceAmount: 200,
      currentRate: 0.5,
    });
    expect(pay).toEqual({ shopCommissionAmount: 0, earningsBeforeTips: 200 });
  });

  it("uses the new shop's rate when the record moves to another shop", () => {
    const pay = calculateCommissionPay({
      record,
      shopId: 8,
      serviceAmount: 100,
      currentRate: 0.5,
    });
    expect(pay.shopCommissionAmount).toBe(50);
  });
});
