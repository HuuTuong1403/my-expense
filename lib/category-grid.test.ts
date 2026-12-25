import { describe, expect, it } from "vitest";
import { gridCategories } from "@/lib/category-grid";

const category = (id: string, sortOrder: number, parentId: string | null = null) => ({
  id,
  sortOrder,
  parentId,
});
const all = [category("c", 3), category("a", 1), category("b", 2), category("a1", 0, "a")];
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe("gridCategories", () => {
  it("shows the first parents in their order", () => {
    expect(ids(gridCategories(all, "", 2))).toEqual(["a", "b"]);
  });

  it("keeps the chosen category visible, in the last place", () => {
    expect(ids(gridCategories(all, "c", 2))).toEqual(["a", "c"]);
    expect(ids(gridCategories(all, "a1", 3))).toEqual(["a", "b", "a1"]);
  });

  it("does not move a category that is already visible", () => {
    expect(ids(gridCategories(all, "a", 2))).toEqual(["a", "b"]);
  });

  it("adds the chosen child when there is still room", () => {
    expect(ids(gridCategories(all, "a1", 7))).toEqual(["a", "b", "c", "a1"]);
  });
});
