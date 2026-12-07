import { describe, expect, it } from "vitest";
import { applyNoteEdit, planBulkEdit } from "@/lib/bulk-edit";
import { bulkUpdateSchema } from "@/lib/validations/transaction";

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

describe("planBulkEdit", () => {
  const base = {
    id: "t1",
    note: "cũ",
    occurredAt: new Date("2026-12-01T16:30:00.000Z"),
  };

  it("computes the new values once from the original document", () => {
    const plan = planBulkEdit(base, {
      date: "2026-12-05",
      note: { mode: "append", text: "công tác" },
    });
    expect(plan).toEqual({
      note: "cũ · công tác",
      occurredAt: new Date("2026-12-05T16:30:00.000Z"),
    });
    // the source document is not mutated, so a transaction retry reuses the same plan
    expect(base.note).toBe("cũ");
  });

  it("sets only the fields being edited", () => {
    expect(planBulkEdit(base, { categoryId: "c1" })).toEqual({ categoryId: "c1" });
  });
});

describe("bulkUpdateSchema", () => {
  it("rejects more than 500 ids with a Vietnamese message", () => {
    const result = bulkUpdateSchema.safeParse({
      ids: Array.from({ length: 501 }, (_, i) => `id${i}`),
      date: "2026-12-05",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Chỉ sửa tối đa 500 giao dịch mỗi lần",
    );
  });
});
