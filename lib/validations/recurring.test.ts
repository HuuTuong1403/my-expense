import { describe, expect, it } from "vitest";
import {
  recurringConfirmSchema,
  recurringCreateSchema,
  recurringUpdateSchema,
} from "@/lib/validations/recurring";

const id = "a".repeat(24);
const valid = {
  name: "Tiền nhà",
  type: "expense",
  amount: 3_500_000,
  walletId: id,
  categoryId: id,
  frequency: "month",
  startDate: "2027-01-01",
  mode: "auto",
};

function firstError(input: unknown) {
  const parsed = recurringCreateSchema.safeParse(input);
  return parsed.success ? null : parsed.error.issues[0]?.message;
}

describe("recurringCreateSchema", () => {
  it("accepts a valid rule and trims the name", () => {
    expect(recurringCreateSchema.parse({ ...valid, name: " Tiền nhà " }).name).toBe("Tiền nhà");
  });

  it.each([
    [{ name: "  " }, "Tên bắt buộc"],
    [{ name: "a".repeat(81) }, "Tên tối đa 80 ký tự"],
    [{ amount: 0 }, "Số tiền phải lớn hơn 0"],
    [{ walletId: "abc" }, "Cần chọn ví"],
    [{ walletId: undefined }, "Cần chọn ví"],
    [{ categoryId: "abc" }, "Cần chọn danh mục"],
    [{ categoryId: null }, "Cần chọn danh mục"],
    [{ startDate: "2027-02-30" }, "Ngày không hợp lệ"],
    [{ startDate: "1/1/2027" }, "Ngày không hợp lệ"],
  ])("rejects %j", (change, message) => {
    expect(firstError({ ...valid, ...change })).toBe(message);
  });

  it("rejects transfers", () => {
    expect(recurringCreateSchema.safeParse({ ...valid, type: "transfer" }).success).toBe(false);
  });
});

describe("recurringUpdateSchema", () => {
  it("needs the next date the form was opened with", () => {
    const update = { ...valid, id, nextDate: "2027-01-01" };
    expect(recurringUpdateSchema.safeParse(update).success).toBe(false);
    expect(
      recurringUpdateSchema.safeParse({ ...update, previousNextDate: "2027-01-01" }).success,
    ).toBe(true);
  });
});

describe("recurringConfirmSchema", () => {
  it("only needs the rule and the period", () => {
    expect(recurringConfirmSchema.safeParse({ id, date: "2027-01-01" }).success).toBe(true);
  });
});
