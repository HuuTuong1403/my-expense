import { describe, expect, it } from "vitest";
import { applyNoteEdit } from "@/lib/bulk-edit";

describe("applyNoteEdit", () => {
  it("appends with a separator", () => {
    expect(applyNoteEdit("ăn trưa", { mode: "append", text: "công tác" })).toBe(
      "ăn trưa · công tác",
    );
  });

  it("appends without a leading separator to an empty note", () => {
    expect(applyNoteEdit("", { mode: "append", text: "công tác" })).toBe("công tác");
  });

  it("replace with empty text clears the note", () => {
    expect(applyNoteEdit("cũ", { mode: "replace", text: "" })).toBe("");
  });

  it("caps the result at 1000 characters", () => {
    expect(
      applyNoteEdit("a".repeat(999), { mode: "append", text: "xyz" }),
    ).toHaveLength(1000);
  });
});
