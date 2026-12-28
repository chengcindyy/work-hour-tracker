/**
 * Pay rules for editing an existing work record: keep the hourly rate and
 * commission rate that applied when the shift was logged, even if the shop's
 * rates have changed since. Shared so the form's estimate matches what is saved.
 */

type NumericLike = string | number | null | undefined;

export type HourlyPaySource = {
  serviceTypeId?: number | null;
  hourlyPay?: NumericLike;
  lineItems?: { serviceTypeId: number; hourlyPay: NumericLike }[];
};

export type CommissionPaySource = {
  shopId: number;
  serviceAmount?: NumericLike;
  shopCommissionAmount?: NumericLike;
  totalEarnings: NumericLike;
  cashTips?: NumericLike;
  cardTips?: NumericLike;
};

function toNumber(value: NumericLike): number | null {
  if (value == null) return null;
  const n = typeof value === "number" ? value : parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

function toCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

/**
 * The hourly rate a record was logged with for a service type, or null if the
 * record doesn't include that service (a newly added one uses today's rate).
 */
export function getOriginalHourlyPay(
  record: HourlyPaySource | null | undefined,
  serviceTypeId: number
): number | null {
  if (!record) return null;
  if (record.lineItems && record.lineItems.length > 0) {
    const item = record.lineItems.find(
      li => li.serviceTypeId === serviceTypeId
    );
    return toNumber(item?.hourlyPay);
  }
  // Legacy records keep a single service and rate on the record itself
  return record.serviceTypeId === serviceTypeId
    ? toNumber(record.hourlyPay)
    : null;
}

/**
 * Records store the commission amount, rounded to cents, but not the rate.
 * Recover the simplest rate that reproduces the stored amount.
 */
function recoverCommissionRate(amount: number, commission: number): number {
  const ratio = commission / amount;
  for (const decimals of [2, 3, 4]) {
    const rate = Number(ratio.toFixed(decimals));
    if (toCents(amount * rate) === toCents(commission)) return rate;
  }
  return ratio;
}

/**
 * Commission and earnings before tips for a service amount. Pass the existing
 * record when editing; without one, or when the record moves to another shop,
 * the shop's current rate applies.
 */
export function calculateCommissionPay(input: {
  record?: CommissionPaySource | null;
  shopId: number;
  serviceAmount: number;
  currentRate: number;
}): { shopCommissionAmount: number; earningsBeforeTips: number } {
  const { record, shopId, serviceAmount, currentRate } = input;
  let rate = currentRate;

  if (record && record.shopId === shopId) {
    const oldAmount = toNumber(record.serviceAmount);
    const oldCommission = toNumber(record.shopCommissionAmount);
    const oldTotal = toNumber(record.totalEarnings);

    if (oldAmount != null && oldAmount > 0 && oldCommission != null) {
      if (oldTotal != null && toCents(oldAmount) === toCents(serviceAmount)) {
        // Amount unchanged: keep the saved figures to the cent
        const oldTips =
          (toNumber(record.cashTips) ?? 0) + (toNumber(record.cardTips) ?? 0);
        return {
          shopCommissionAmount: oldCommission,
          earningsBeforeTips: toCents(oldTotal - oldTips) / 100,
        };
      }
      rate = recoverCommissionRate(oldAmount, oldCommission);
    }
  }

  return {
    shopCommissionAmount: serviceAmount * rate,
    earningsBeforeTips: serviceAmount * (1 - rate),
  };
}
