import { describe, expect, it } from "vitest";
import { categoryShares } from "@/lib/category-share";

const slice = (name: string, value: number) => ({ name, value, color: "#111111" });

describe("categoryShares", () => {
  it("sorts by amount and adds percentages", () => {
    expect(categoryShares([slice("A", 25), slice("B", 75)])).toEqual([
      { ...slice("B", 75), percent: 75 },
      { ...slice("A", 25), percent: 25 },
    ]);
  });

  it("folds the smallest categories into one row when there are too many", () => {
    const rows = categoryShares([slice("A", 50), slice("B", 30), slice("C", 15), slice("D", 5)], 3);
    expect(rows.map((row) => [row.name, row.value])).toEqual([
      ["A", 50],
      ["B", 30],
      ["2 danh mục khác", 20],
    ]);
  });

  it("is empty when nothing was spent", () => {
    expect(categoryShares([])).toEqual([]);
    expect(categoryShares([slice("A", 0)])).toEqual([]);
  });
});
