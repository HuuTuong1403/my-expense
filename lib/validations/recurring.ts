import { z } from "zod";

export const RECURRING_MAX_RULES = 100;

const objectId = (message: string) =>
  z.string({ error: message }).regex(/^[0-9a-f]{24}$/i, message);

const dateKey = z
  .string({ error: "Ngày không hợp lệ" })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, "Ngày không hợp lệ");

const ruleId = objectId("Không tìm thấy khoản định kỳ");
const amount = z.coerce
  .number({ error: "Số tiền không hợp lệ" })
  .positive("Số tiền phải lớn hơn 0");

const ruleFields = z.object({
  name: z
    .string({ error: "Tên bắt buộc" })
    .trim()
    .min(1, "Tên bắt buộc")
    .max(80, "Tên tối đa 80 ký tự"),
  type: z.enum(["income", "expense"]),
  amount,
  walletId: objectId("Cần chọn ví"),
  categoryId: objectId("Cần chọn danh mục"),
  frequency: z.enum(["week", "month", "year"]),
  mode: z.enum(["auto", "confirm"]),
});

export const recurringCreateSchema = ruleFields.extend({ startDate: dateKey });

export const recurringUpdateSchema = ruleFields.extend({
  id: ruleId,
  nextDate: dateKey,
  previousNextDate: dateKey,
});

export const recurringConfirmSchema = z.object({
  id: ruleId,
  date: dateKey,
  amount: amount.optional(),
  occurredDate: dateKey.optional(),
});

export const recurringSkipSchema = z.object({ id: ruleId, date: dateKey });

export const recurringStatusSchema = z.object({
  id: ruleId,
  status: z.enum(["active", "paused"]),
});

export const recurringDeleteSchema = z.object({ id: ruleId });
