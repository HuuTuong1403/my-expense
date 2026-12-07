import { describe, expect, it } from "vitest";
import {
  categoryKindMatches,
  hintFor,
  nextCategoryState,
  pickHints,
} from "@/lib/category-hint";

const day = (n: number) => new Date(Date.UTC(2026, 11, n));

describe("pickHints", () => {
  it("picks the most used category for an amount", () => {
    const hints = pickHints([
      { type: "expense", amount: 25000, categoryId: "cafe", count: 3, lastAt: day(1) },
      { type: "expense", amount: 25000, categoryId: "breakfast", count: 2, lastAt: day(5) },
    ]);
    expect(hints.expense["25000"]).toBe("cafe");
  });

  it("ignores amounts used only once", () => {
    const hints = pickHints([
      { type: "expense", amount: 99000, categoryId: "gift", count: 1, lastAt: day(1) },
    ]);
    expect(hints.expense["99000"]).toBeUndefined();
  });

  it("breaks ties by the most recent use", () => {
    const hints = pickHints([
      { type: "expense", amount: 30000, categoryId: "old", count: 2, lastAt: day(1) },
      { type: "expense", amount: 30000, categoryId: "new", count: 2, lastAt: day(9) },
    ]);
    expect(hints.expense["30000"]).toBe("new");
  });

  it("keeps income and expense separate", () => {
    const hints = pickHints([
      { type: "expense", amount: 500000, categoryId: "rent", count: 2, lastAt: day(1) },
      { type: "income", amount: 500000, categoryId: "bonus", count: 2, lastAt: day(1) },
    ]);
    expect(hints.expense["500000"]).toBe("rent");
    expect(hints.income["500000"]).toBe("bonus");
  });
});

describe("nextCategoryState", () => {
  it("auto-fills an empty category from the hint", () => {
    expect(
      nextCategoryState({ hint: "cafe", categoryId: "", source: null, categoryKindMatches: true }),
    ).toEqual({ categoryId: "cafe", source: "auto" });
  });

  it("never overrides a category the user picked", () => {
    expect(
      nextCategoryState({ hint: "cafe", categoryId: "x", source: "user", categoryKindMatches: true }),
    ).toEqual({ categoryId: "x", source: "user" });
  });

  it("clears an auto-filled category when the hint disappears", () => {
    expect(
      nextCategoryState({ hint: undefined, categoryId: "cafe", source: "auto", categoryKindMatches: true }),
    ).toEqual({ categoryId: "", source: null });
  });

  it("replaces a user category of the wrong kind after a type switch", () => {
    expect(
      nextCategoryState({ hint: "salary", categoryId: "x", source: "user", categoryKindMatches: false }),
    ).toEqual({ categoryId: "salary", source: "auto" });
  });

  it("clears a wrong-kind category when there is no hint", () => {
    expect(
      nextCategoryState({ hint: undefined, categoryId: "x", source: "user", categoryKindMatches: false }),
    ).toEqual({ categoryId: "", source: null });
  });

  it("keeps a user category when there is no hint", () => {
    expect(
      nextCategoryState({ hint: undefined, categoryId: "x", source: "user", categoryKindMatches: true }),
    ).toEqual({ categoryId: "x", source: "user" });
  });
});

describe("hintFor", () => {
  const hints = { expense: { "25000": "cafe" }, income: { "25000": "tip" } };

  it("looks up by type and amount", () => {
    expect(hintFor(hints, "expense", 25000)).toBe("cafe");
    expect(hintFor(hints, "income", 25000)).toBe("tip");
  });

  it("returns undefined for transfers, empty amounts or missing hints", () => {
    expect(hintFor(hints, "transfer", 25000)).toBeUndefined();
    expect(hintFor(hints, "expense", "")).toBeUndefined();
    expect(hintFor(undefined, "expense", 25000)).toBeUndefined();
  });
});

describe("categoryKindMatches", () => {
  const categories = [
    { id: "cafe", kind: "expense" as const },
    { id: "salary", kind: "income" as const },
  ];

  it("is true for an empty category or one of the same kind", () => {
    expect(categoryKindMatches(categories, "", "income")).toBe(true);
    expect(categoryKindMatches(categories, "cafe", "expense")).toBe(true);
  });

  it("is false when the category belongs to the other kind", () => {
    expect(categoryKindMatches(categories, "cafe", "income")).toBe(false);
  });
});
