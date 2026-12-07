import { describe, expect, it } from "vitest";
import {
  checkState,
  toggleCategory,
  triggerLabel,
  type CategoryNode,
} from "@/lib/category-selection";

const tree: CategoryNode[] = [
  { id: "food", name: "food", parentId: null },
  { id: "cafe", name: "cafe", parentId: "food" },
  { id: "lunch", name: "lunch", parentId: "food" },
  { id: "salary", name: "salary", parentId: null },
  { id: "fun", name: "fun", parentId: null },
];

const sorted = (ids: string[]) => [...ids].sort();

describe("toggleCategory", () => {
  it("selecting a parent selects all its children", () => {
    expect(sorted(toggleCategory(tree, [], "food"))).toEqual(["cafe", "food", "lunch"]);
  });

  it("unselecting a child drops it and its parent", () => {
    expect(toggleCategory(tree, ["food", "cafe", "lunch"], "cafe")).toEqual(["lunch"]);
  });

  it("selecting the last missing child selects the parent too", () => {
    expect(sorted(toggleCategory(tree, ["lunch"], "cafe"))).toEqual(["cafe", "food", "lunch"]);
  });

  it("unselecting a parent drops it and all its children", () => {
    expect(toggleCategory(tree, ["food", "cafe", "lunch", "fun"], "food")).toEqual(["fun"]);
  });

  it("a parent without children toggles alone", () => {
    expect(toggleCategory(tree, [], "salary")).toEqual(["salary"]);
  });
});

describe("checkState", () => {
  it("is indeterminate when only some children are selected", () => {
    expect(checkState(tree, ["lunch"], "food")).toBe("indeterminate");
  });

  it("is true/false for selected and unselected items", () => {
    expect(checkState(tree, ["salary"], "salary")).toBe(true);
    expect(checkState(tree, [], "salary")).toBe(false);
    expect(checkState(tree, ["food", "cafe", "lunch"], "food")).toBe(true);
  });
});

describe("triggerLabel", () => {
  it.each([
    [[], "Tất cả danh mục"],
    [["cafe"], "cafe"],
    [["food", "cafe", "lunch"], "food"],
    [["cafe", "salary"], "cafe, salary"],
    [["cafe", "salary", "fun", "lunch"], "cafe, salary +2"],
  ])("%j → %s", (selected, label) => {
    expect(triggerLabel(tree, selected as string[], "Tất cả danh mục")).toBe(label);
  });
});
