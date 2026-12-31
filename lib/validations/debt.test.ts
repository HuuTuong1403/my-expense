import { describe, expect, it } from "vitest";
import {
  debtCreateSchema,
  debtIdSchema,
  debtPaymentRemoveSchema,
  debtPaySchema,
  debtUpdateSchema,
} from "@/lib/validations/debt";

const id = "0123456789abcdef01234567";
const input = {
  direction: "lend",
  person: "Lan",
  amount: 2_000_000,
  date: "2026-10-01",
  dueDate: null,
  walletId: null,
  note: "",
};

const message = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;
const create = (extra: Record<string, unknown>) =>
  debtCreateSchema.safeParse({ ...input, ...extra });

describe("debt schemas", () => {
  it("accepts no due date and no wallet", () => {
    expect(create({}).data).toEqual(input);
  });

  it("cleans the name and the note", () => {
    const parsed = create({ person: "  chị   Ha\u0300 ", note: "  Mua xe  " });
    expect(parsed.data).toMatchObject({ person: "chị Hà", note: "Mua xe" });
  });

  it("refuses a blank or long name", () => {
    expect(message(create({ person: "   " }))).toBe("Nhập tên người vay hoặc cho vay");
    expect(message(create({ person: undefined }))).toBe("Nhập tên người vay hoặc cho vay");
    expect(message(create({ person: "a".repeat(61) }))).toBe("Tên tối đa 60 ký tự");
    expect(create({ person: `  ${"a".repeat(60)}  ` }).success).toBe(true);
  });

  it("refuses a long note", () => {
    expect(message(create({ note: "a".repeat(201) }))).toBe("Ghi chú tối đa 200 ký tự");
  });

  it("takes whole amounts from 1", () => {
    expect(message(create({ amount: 1.5 }))).toBe("Số tiền phải là số nguyên");
    expect(create({ amount: 0 }).success).toBe(false);
    expect(create({ amount: -1 }).success).toBe(false);
    expect(create({ amount: 1 }).success).toBe(true);
    const payment = { id, paidAmount: 0, amount: 0.5, date: "2026-10-01", walletId: null };
    expect(debtPaySchema.safeParse(payment).success).toBe(false);
  });

  it("refuses a due date before the debt", () => {
    const early = { dueDate: "2026-09-30" };
    const text = "Ngày hẹn trả không được trước ngày vay";
    expect(message(create(early))).toBe(text);
    expect(message(debtUpdateSchema.safeParse({ ...input, ...early, id, paidAmount: 0 }))).toBe(text);
    expect(create({ dueDate: "2026-10-01" }).success).toBe(true);
  });

  it("gives a message for a malformed id", () => {
    expect(message(debtIdSchema.safeParse({ id: "x" }))).toBe("Không tìm thấy khoản nợ");
    expect(debtPaymentRemoveSchema.safeParse({ id, paymentId: "x" }).success).toBe(false);
    expect(message(create({ walletId: "x" }))).toBe("Ví không hợp lệ");
  });
});
