import { occurrence } from "@/lib/recurrence";
import type { CategoryDefinition } from "@/lib/receipt-ocr";

// Pure maths for installment plans. Kept free of server imports so the form
// can share it. Periods are counted from 1; period 1 is paid on startDate.

export interface InstallmentPlan {
  totalAmount: number;
  months: number;
  monthlyFee: number;
  startDate: string;
}

export const INSTALLMENT_CATEGORY: CategoryDefinition = {
  name: "Trả góp",
  kind: "expense",
  icon: "MdCreditCard",
  color: "#0891b2",
};

export const MONTH_PRESETS = [3, 6, 12, 24, 36];
export const MIN_MONTHS = 2;
export const MAX_MONTHS = 120;

/** Principal paid in one period. The last period takes the rounding remainder. */
export function principalOf(plan: InstallmentPlan, period: number): number {
  const base = Math.floor(plan.totalAmount / plan.months);
  if (period === plan.months) {
    return plan.totalAmount - base * (plan.months - 1);
  }
  return base;
}

/** Amount due in one period: principal plus the monthly fee. */
export function paymentOf(plan: InstallmentPlan, period: number): number {
  return principalOf(plan, period) + plan.monthlyFee;
}

/** Due date of a period, counted from the start date. */
export function periodDate(startDate: string, period: number): string {
  return occurrence(startDate, "month", period - 1);
}

export function endDateOf(startDate: string, months: number): string {
  return periodDate(startDate, months);
}

/** Principal still owed after `paidCount` periods have been paid. */
export function remainingPrincipal(
  plan: InstallmentPlan,
  paidCount: number,
): number {
  let total = 0;
  for (let period = paidCount + 1; period <= plan.months; period += 1) {
    total += principalOf(plan, period);
  }
  return total;
}

/** Principal plus the fees of the periods not yet paid. */
export function remainingTotal(plan: InstallmentPlan, paidCount: number): number {
  const unpaid = Math.max(plan.months - paidCount, 0);
  return remainingPrincipal(plan, paidCount) + plan.monthlyFee * unpaid;
}

/** Periods whose due date is strictly before `today`. */
export function elapsedPeriods(
  startDate: string,
  months: number,
  today: string,
): number {
  let count = 0;
  for (let period = 1; period <= months; period += 1) {
    if (periodDate(startDate, period) >= today) {
      break;
    }
    count += 1;
  }
  return count;
}

/** Unpaid periods whose due date is on or before `today`. */
export function pendingPeriods(
  plan: InstallmentPlan,
  paidCount: number,
  today: string,
): number {
  let count = 0;
  for (let period = paidCount + 1; period <= plan.months; period += 1) {
    if (periodDate(plan.startDate, period) > today) {
      break;
    }
    count += 1;
  }
  return count;
}
