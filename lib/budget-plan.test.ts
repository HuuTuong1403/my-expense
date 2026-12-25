import { describe, expect, it } from "vitest";
import { budgetLevel, budgetPercent, budgetTotals, daysLeftInMonth, perDay, shiftMonth } from "@/lib/budget-plan";

describe("budgetLevel", () => {
  it("warns from 80% and is over from 100%", () => {
    expect(budgetLevel(79, 100)).toBe("ok");
    expect(budgetLevel(80, 100)).toBe("warning");
    expect(budgetLevel(100, 100)).toBe("over");
  });
});

describe("budgetPercent", () => {
  it("rounds down so 99.6% is not shown as 100%", () => {
    expect(budgetPercent(996, 1000)).toBe(99);
    expect(budgetPercent(1620, 1500)).toBe(108);
    expect(budgetPercent(5, 0)).toBe(0);
  });
});

describe("daysLeftInMonth", () => {
  it("counts today in the current month", () => {
    expect(daysLeftInMonth(2026, 12, "2026-12-25")).toBe(7);
    expect(daysLeftInMonth(2026, 12, "2026-12-31")).toBe(1);
  });
  it("is null for any other month", () => {
    expect(daysLeftInMonth(2026, 11, "2026-12-25")).toBeNull();
    expect(daysLeftInMonth(2027, 1, "2026-12-25")).toBeNull();
  });
});

describe("perDay", () => {
  it("splits what is left over the remaining days, never negative", () => {
    expect(perDay(2_100_000, 7)).toBe(300_000);
    expect(perDay(100, 3)).toBe(33);
    expect(perDay(-5, 7)).toBe(0);
  });
});

describe("budgetTotals", () => {
  it("only counts spending in categories that have a budget", () => {
    expect(
      budgetTotals([
        { amount: 1000, spent: 400 },
        { amount: 0, spent: 9999 },
      ]),
    ).toEqual({ amount: 1000, spent: 400, remaining: 600 });
  });
});

describe("shiftMonth", () => {
  it("crosses the year in both directions", () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(shiftMonth({ year: 2026, month: 3 }, -5)).toEqual({ year: 2025, month: 10 });
  });
});
