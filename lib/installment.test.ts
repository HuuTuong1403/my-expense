import { describe, expect, it } from "vitest";
import {
  elapsedPeriods,
  endDateOf,
  paymentOf,
  pendingPeriods,
  periodDate,
  principalOf,
  remainingPrincipal,
  remainingTotal,
} from "@/lib/installment";

const plan = (extra = {}) => ({
  totalAmount: 12_000_000,
  months: 12,
  monthlyFee: 0,
  startDate: "2026-09-15",
  ...extra,
});

describe("installment payments", () => {
  it("puts the rounding remainder in the last period", () => {
    const p = plan({ totalAmount: 10_000_000, months: 3 });
    expect([1, 2, 3].map((n) => principalOf(p, n))).toEqual([
      3_333_333, 3_333_333, 3_333_334,
    ]);
  });

  it("adds the monthly fee to each payment", () => {
    expect(paymentOf(plan({ monthlyFee: 50_000 }), 1)).toBe(1_050_000);
  });
});

describe("installment dates", () => {
  it("keeps day 31 after a short month and across years", () => {
    expect([1, 2, 3, 4].map((n) => periodDate("2026-12-31", n))).toEqual([
      "2026-12-31",
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
  });

  it("ends on the date of the last payment", () => {
    expect(endDateOf("2027-01-15", 12)).toBe("2027-12-15");
  });

  it("counts only periods before today as elapsed", () => {
    expect(elapsedPeriods("2026-09-15", 12, "2026-12-15")).toBe(3);
    expect(elapsedPeriods("2026-09-15", 12, "2026-12-28")).toBe(4);
    expect(elapsedPeriods("2027-01-01", 12, "2026-12-28")).toBe(0);
    expect(elapsedPeriods("2020-01-01", 12, "2026-12-28")).toBe(12);
  });

  it("counts due periods that are not paid, today included", () => {
    expect(pendingPeriods(plan(), 3, "2026-12-15")).toBe(1);
    expect(pendingPeriods(plan(), 2, "2026-12-15")).toBe(2);
    expect(pendingPeriods(plan(), 4, "2026-12-15")).toBe(0);
    expect(pendingPeriods(plan(), 12, "2030-01-01")).toBe(0);
  });
});

describe("installment balances", () => {
  it("computes what is left", () => {
    const p = plan({ monthlyFee: 50_000 });
    expect(remainingPrincipal(p, 3)).toBe(9_000_000);
    expect(remainingTotal(p, 3)).toBe(9_450_000);
    expect(
      remainingPrincipal(plan({ totalAmount: 10_000_000, months: 3 }), 2),
    ).toBe(3_333_334);
    expect(remainingTotal(p, 12)).toBe(0);
  });
});
