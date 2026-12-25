import { describe, expect, it } from "vitest";
import { fillMonths, monthsEndingAt } from "@/lib/month-series";

describe("monthsEndingAt", () => {
  it("goes back across the year", () => {
    expect(monthsEndingAt({ year: 2026, month: 2 }, 4)).toEqual([
      { year: 2025, month: 11 },
      { year: 2025, month: 12 },
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
    ]);
  });
});

describe("fillMonths", () => {
  it("keeps months without transactions as zero", () => {
    expect(
      fillMonths(
        [
          { year: 2025, month: 12 },
          { year: 2026, month: 1 },
        ],
        [{ _id: { year: 2026, month: 1, type: "expense" }, total: 500 }],
      ),
    ).toEqual([
      { label: "T12", income: 0, expense: 0 },
      { label: "T1", income: 0, expense: 500 },
    ]);
  });
});
