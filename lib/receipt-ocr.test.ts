import { describe, expect, it } from "vitest";
import {
  buildOcrPrompt,
  combineSelected,
  extractReceiptsInputSchema,
  formatImageList,
  findTransferCategory,
  normalizeExtraction,
  vnLocalToIso,
  type ExtractedReceipt,
  undoFill,
} from "@/lib/receipt-ocr";

describe("vnLocalToIso", () => {
  it("converts Vietnam local time to UTC, keeping the VN day", () => {
    expect(vnLocalToIso("2026-12-07 23:30")).toBe("2026-12-07T16:30:00.000Z");
  });

  it("treats a bare date as midnight Vietnam time", () => {
    expect(vnLocalToIso("2026-12-07")).toBe("2026-12-06T17:00:00.000Z");
  });

  it("rejects impossible or differently formatted dates", () => {
    expect(vnLocalToIso("2026-02-30 10:00")).toBeNull();
    expect(vnLocalToIso("07/12/2026")).toBeNull();
    expect(vnLocalToIso("2026-12-07 25:00")).toBeNull();
  });
});

describe("buildOcrPrompt", () => {
  it("mentions the image count, the grouping rule and VND", () => {
    const prompt = buildOcrPrompt(3);
    expect(prompt).toContain("3");
    expect(prompt).toContain("cùng một hoá đơn");
    expect(prompt).toContain("VND");
  });

  it("accepts bank transfer screenshots and asks for their kind", () => {
    const prompt = buildOcrPrompt(1);
    expect(prompt).toContain("chuyển khoản");
    expect(prompt).toContain('"transfer"');
    expect(prompt).toContain("người nhận");
  });
});

describe("normalizeExtraction", () => {
  const item = (
    imageIndexes: number[],
    extra: Partial<{
      kind: "receipt" | "transfer";
      total: number | null;
      date: string | null;
      merchant: string | null;
    }> = {},
  ) => ({
    imageIndexes,
    kind: "receipt" as "receipt" | "transfer",
    total: 1000,
    date: null,
    merchant: null,
    ...extra,
  });

  it("normalizes a receipt photographed in two images", () => {
    expect(
      normalizeExtraction(
        {
          receipts: [
            item([1, 2], {
              total: 125000,
              date: "2026-12-07 08:15",
              merchant: " Highlands ",
            }),
          ],
        },
        3,
      ),
    ).toEqual({
      receipts: [
        {
          imageIndexes: [1, 2],
          kind: "receipt",
          total: 125000,
          occurredAt: "2026-12-07T01:15:00.000Z",
          merchant: "Highlands",
        },
      ],
      unmatchedImages: [3],
    });
  });

  it("drops out-of-range or non-integer image indexes and empty receipts", () => {
    const result = normalizeExtraction(
      { receipts: [item([7]), item([0, 1.5]), item([2, 9])] },
      3,
    );
    expect(result.receipts.map((receipt) => receipt.imageIndexes)).toEqual([[2]]);
    expect(result.unmatchedImages).toEqual([1, 3]);
  });

  it("keeps an image only in the first receipt that claims it", () => {
    const result = normalizeExtraction({ receipts: [item([1]), item([1, 2])] }, 2);
    expect(result.receipts.map((receipt) => receipt.imageIndexes)).toEqual([[1], [2]]);
  });

  it("nulls invalid totals and rounds valid ones", () => {
    const result = normalizeExtraction(
      {
        receipts: [
          item([1], { total: -5 }),
          item([2], { total: 0 }),
          item([3], { total: Number.NaN }),
          item([4], { total: 99999.6 }),
        ],
      },
      4,
    );
    expect(result.receipts.map((receipt) => receipt.total)).toEqual([
      null,
      null,
      null,
      100000,
    ]);
  });

  it("nulls empty merchants and caps long ones at 100 characters", () => {
    const result = normalizeExtraction(
      { receipts: [item([1], { merchant: "" }), item([2], { merchant: "x".repeat(150) })] },
      2,
    );
    expect(result.receipts[0].merchant).toBeNull();
    expect(result.receipts[1].merchant).toHaveLength(100);
  });

  it("keeps whether each item is a receipt or a transfer", () => {
    const result = normalizeExtraction(
      { receipts: [item([1], { kind: "transfer" }), item([2])] },
      2,
    );
    expect(result.receipts.map((receipt) => receipt.kind)).toEqual([
      "transfer",
      "receipt",
    ]);
  });
});

describe("combineSelected", () => {
  const receipts: ExtractedReceipt[] = [
    { imageIndexes: [2], kind: "receipt", total: 100000, occurredAt: "X", merchant: "A" },
    { imageIndexes: [1], kind: "transfer", total: 50000, occurredAt: "Y", merchant: "B" },
    { imageIndexes: [3], kind: "receipt", total: null, occurredAt: null, merchant: "A" },
    { imageIndexes: [4], kind: "transfer", total: 20000, occurredAt: null, merchant: "C" },
  ];

  it("sums totals, takes the date of the earliest image and joins unique merchants", () => {
    expect(combineSelected(receipts, [0, 1, 2])).toEqual({
      amount: 150000,
      occurredAt: "Y",
      note: "B, A",
      isTransfer: false,
    });
  });

  it("marks the fill as a transfer only when every ticked item is one", () => {
    expect(combineSelected(receipts, [1, 3]).isTransfer).toBe(true);
    expect(combineSelected(receipts, [0, 1]).isTransfer).toBe(false);
  });

  it("returns an empty fill when nothing is selected", () => {
    expect(combineSelected(receipts, [])).toEqual({
      amount: 0,
      occurredAt: null,
      note: "",
      isTransfer: false,
    });
  });
});

describe("extractReceiptsInputSchema", () => {
  it("requires 1 to 5 distinct public ids", () => {
    expect(extractReceiptsInputSchema.safeParse({ publicIds: [] }).success).toBe(false);
    expect(
      extractReceiptsInputSchema.safeParse({
        publicIds: ["a", "b", "c", "d", "e", "f"],
      }).success,
    ).toBe(false);
    expect(
      extractReceiptsInputSchema.safeParse({ publicIds: ["a", "a"] }).error?.issues[0]
        ?.message,
    ).toBe("Ảnh hoá đơn không hợp lệ");
  });
});

describe("formatImageList", () => {
  it("joins image numbers with commas", () => {
    expect(formatImageList([3, 4])).toBe("3, 4");
  });
});

describe("undoFill", () => {
  const previous = { amount: 10, note: "", occurredAt: new Date("2026-12-01T03:00:00Z") };
  const applied = { amount: 50, note: "Circle K", occurredAt: new Date("2026-12-07T16:30:00Z") };

  it("restores every field the user has not touched since the fill", () => {
    const current = { ...applied, occurredAt: new Date(applied.occurredAt) };
    expect(undoFill(current, applied, previous)).toEqual(previous);
  });

  it("keeps fields the user edited after the fill", () => {
    const current = { ...applied, note: "Circle K - mua nước" };
    expect(undoFill(current, applied, previous)).toEqual({
      amount: 10,
      occurredAt: previous.occurredAt,
    });
  });

  it("restores linked fields only when all of them are untouched", () => {
    const prev = { categoryId: "a", categorySource: "hint" };
    const app = { categoryId: "b", categorySource: "hint" };
    const linked = [["categoryId", "categorySource"] as const];
    expect(
      undoFill({ categoryId: "b", categorySource: "user" }, app, prev, linked),
    ).toEqual({});
    expect(undoFill({ ...app }, app, prev, linked)).toEqual(prev);
  });
});

describe("findTransferCategory", () => {
  it("finds the expense category named Chuyển tiền, ignoring case and spaces", () => {
    const categories = [
      { id: "a", name: "Chuyển tiền", kind: "income" },
      { id: "b", name: "Ăn uống", kind: "expense" },
      { id: "c", name: "  chuyển TIỀN ", kind: "expense" },
    ];
    expect(findTransferCategory(categories)?.id).toBe("c");
  });

  it("matches names written with decomposed Vietnamese characters", () => {
    const decomposed = "Chuyển tiền".normalize("NFD");
    expect(
      findTransferCategory([{ id: "x", name: decomposed, kind: "expense" }])?.id,
    ).toBe("x");
  });

  it("returns undefined when there is no such category", () => {
    expect(findTransferCategory([{ id: "b", name: "Ăn uống", kind: "expense" }])).toBeUndefined();
  });
});
