import { describe, expect, it } from "vitest";
import { transactionSchema } from "@/lib/validations/transaction";

const base = {
  type: "expense",
  amount: 25000,
  walletId: "w1",
  categoryId: "c1",
  occurredAt: "2026-12-07T10:00:00.000Z",
};
const img = (id: string) => ({ url: `https://x/${id}`, publicId: id });

describe("transactionSchema receipts", () => {
  it("rejects more than 5 receipts", () => {
    const result = transactionSchema.safeParse({
      ...base,
      receipts: ["a", "b", "c", "d", "e", "f"].map(img),
    });
    expect(result.error?.issues[0]?.message).toBe("Tối đa 5 ảnh mỗi giao dịch");
  });

  it("rejects duplicate receipts", () => {
    const result = transactionSchema.safeParse({
      ...base,
      receipts: [img("a"), img("a")],
    });
    expect(result.error?.issues[0]?.message).toBe("Ảnh hoá đơn bị trùng");
  });

  it("defaults to no receipts", () => {
    const result = transactionSchema.safeParse(base);
    expect(result.success).toBe(true);
    expect(result.data?.receipts).toEqual([]);
  });
});
