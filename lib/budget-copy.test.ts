import { describe, expect, it } from "vitest";
import { planBudgetCopy, type BudgetRow } from "@/lib/budget-copy";

const target = { year: 2027, month: 1 };
const current = { year: 2026, month: 12 };
const row = (year: number, month: number, categoryId: string, amount: number): BudgetRow => ({
  year,
  month,
  categoryId,
  amount,
});

function plan(rows: BudgetRow[], extra: Partial<Parameters<typeof planBudgetCopy>[0]> = {}) {
  return planBudgetCopy({ target, current, rows, categoryIds: ["food", "home"], ...extra });
}

describe("planBudgetCopy", () => {
  it("uses the latest earlier month that has a budget", () => {
    expect(
      plan([
        row(2026, 10, "food", 1),
        row(2026, 11, "food", 3_000_000),
        row(2026, 11, "home", 5_000_000),
        row(2026, 12, "food", 0),
      ]),
    ).toEqual({
      source: { year: 2026, month: 11 },
      items: [
        { categoryId: "food", amount: 3_000_000 },
        { categoryId: "home", amount: 5_000_000 },
      ],
    });
  });

  it("crosses the year", () => {
    expect(plan([row(2026, 12, "food", 10), row(2026, 2, "food", 20)])?.source).toEqual({
      year: 2026,
      month: 12,
    });
  });

  it("looks back 12 months, not 13", () => {
    expect(plan([row(2026, 1, "food", 10)])?.source).toEqual({ year: 2026, month: 1 });
    expect(plan([row(2025, 12, "food", 10)])).toBeNull();
  });

  it("never copies from a later month", () => {
    expect(plan([row(2027, 2, "food", 10)])).toBeNull();
  });

  it("keeps budgets already set and fills the ones at 0", () => {
    const rows = [
      row(2026, 12, "food", 10),
      row(2026, 12, "home", 20),
      row(2027, 1, "food", 99),
      row(2027, 1, "home", 0),
    ];
    expect(plan(rows)?.items).toEqual([{ categoryId: "home", amount: 20 }]);
  });

  it("skips categories that no longer exist", () => {
    const rows = [row(2026, 12, "gone", 10), row(2026, 12, "food", 20)];
    expect(plan(rows)?.items).toEqual([{ categoryId: "food", amount: 20 }]);
  });

  it("offers nothing for a month that has passed", () => {
    const rows = [row(2026, 10, "food", 10)];
    expect(plan(rows, { target: { year: 2026, month: 11 } })).toBeNull();
    expect(plan(rows, { target: current })?.items).toHaveLength(1);
  });

  it("does not go further back when the source has nothing to add", () => {
    const rows = [
      row(2026, 11, "home", 20),
      row(2026, 12, "food", 10),
      row(2027, 1, "food", 99),
    ];
    expect(plan(rows)).toBeNull();
  });
});
