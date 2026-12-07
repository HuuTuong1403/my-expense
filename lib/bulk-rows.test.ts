import { describe, expect, it } from "vitest";
import {
  createRow,
  isBlankRow,
  mapRowErrors,
  summarizeRows,
  toPayloads,
  type BulkRow,
} from "@/lib/bulk-rows";

const when = new Date("2026-12-07T03:00:00.000Z");

function row(patch: Partial<BulkRow> = {}): BulkRow {
  return { ...createRow({ walletId: "w1", occurredAt: when }), ...patch };
}

describe("createRow", () => {
  it("starts as an empty expense row with the given defaults", () => {
    const created = createRow({ walletId: "w1", occurredAt: when });
    expect(created).toMatchObject({
      type: "expense",
      amount: "",
      categoryId: "",
      categorySource: null,
      walletId: "w1",
      walletTouched: false,
      dateTouched: false,
      note: "",
      receipts: [],
      uploading: false,
    });
    expect(created.occurredAt).toEqual(when);
    expect(createRow({ walletId: "", occurredAt: when }).key).not.toBe(created.key);
  });
});

describe("isBlankRow", () => {
  it("is blank when nothing was entered", () => {
    expect(isBlankRow(row())).toBe(true);
  });

  it("is not blank once any of amount, category, note or receipt is set", () => {
    expect(isBlankRow(row({ amount: 1000 }))).toBe(false);
    expect(isBlankRow(row({ categoryId: "c" }))).toBe(false);
    expect(isBlankRow(row({ note: "x" }))).toBe(false);
    expect(isBlankRow(row({ receipts: [{ url: "u", publicId: "p" }] }))).toBe(false);
  });

  it("treats whitespace-only notes as blank", () => {
    expect(isBlankRow(row({ note: "   " }))).toBe(true);
  });
});

describe("toPayloads", () => {
  it("skips blank rows and maps payloads back to display indexes", () => {
    const rows = [row({ amount: 10 }), row(), row({ amount: 20 })];
    const { payloads, indexMap } = toPayloads(rows);
    expect(payloads).toHaveLength(2);
    expect(indexMap).toEqual([0, 2]);
  });

  it("builds a create payload from a row", () => {
    const { payloads } = toPayloads([
      row({
        type: "income",
        amount: 500000,
        categoryId: "salary",
        walletId: "w2",
        note: "lương",
        receipts: [{ url: "https://x/y", publicId: "my-expense/receipts/u/abc" }],
      }),
    ]);
    expect(payloads[0]).toEqual({
      type: "income",
      amount: 500000,
      walletId: "w2",
      fromWalletId: null,
      toWalletId: null,
      categoryId: "salary",
      occurredAt: "2026-12-07T03:00:00.000Z",
      note: "lương",
      receipts: [{ url: "https://x/y", publicId: "my-expense/receipts/u/abc" }],
    });
  });

  it("sends 0 for an empty amount so the server reports the row", () => {
    const { payloads } = toPayloads([row({ categoryId: "c" })]);
    expect(payloads[0].amount).toBe(0);
    expect(payloads[0].receipts).toEqual([]);
  });
});

describe("mapRowErrors", () => {
  it("translates payload indexes to display indexes", () => {
    expect(mapRowErrors({ 1: "Cần chọn danh mục" }, [0, 2])).toEqual({
      2: "Cần chọn danh mục",
    });
  });
});

describe("summarizeRows", () => {
  it("counts non-blank rows and sums by type", () => {
    expect(
      summarizeRows([
        row({ amount: 25000 }),
        row({ type: "income", amount: 100000 }),
        row(),
        row({ amount: 5000 }),
      ]),
    ).toEqual({ count: 3, expense: 30000, income: 100000 });
  });
});
