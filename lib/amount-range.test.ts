import { describe, expect, it } from "vitest";
import { amountRangeCondition } from "@/lib/amount-range";

describe("amountRangeCondition", () => {
  it("returns null when neither bound is set", () => {
    expect(amountRangeCondition(undefined, undefined)).toBeNull();
  });

  it("uses only the bound that is set", () => {
    expect(amountRangeCondition(50000, undefined)).toEqual({ $gte: 50000 });
    expect(amountRangeCondition(undefined, 200000)).toEqual({ $lte: 200000 });
  });

  it("includes both ends of the range", () => {
    expect(amountRangeCondition(50000, 200000)).toEqual({
      $gte: 50000,
      $lte: 200000,
    });
  });

  it("swaps the bounds when the minimum is above the maximum", () => {
    expect(amountRangeCondition(200000, 50000)).toEqual({
      $gte: 50000,
      $lte: 200000,
    });
  });
});
