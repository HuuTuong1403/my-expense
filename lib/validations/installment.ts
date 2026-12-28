import { z } from "zod";
import { MAX_MONTHS, MIN_MONTHS } from "@/lib/installment";
import { dateKey, objectId, positiveAmount } from "@/lib/validations/fields";

export const INSTALLMENT_MAX_PLANS = 100;

const planId = objectId("Không tìm thấy khoản trả góp");
const amount = positiveAmount.int("Số tiền phải là số nguyên");
const count = z.coerce
  .number({ error: "Số kỳ không hợp lệ" })
  .int("Số kỳ không hợp lệ")
  .min(0, "Số kỳ không hợp lệ");
const monthCount = `Số tháng từ ${MIN_MONTHS} đến ${MAX_MONTHS}`;

const planFields = z.object({
  name: z
    .string({ error: "Tên bắt buộc" })
    .trim()
    .min(1, "Tên bắt buộc")
    .max(80, "Tên tối đa 80 ký tự"),
  totalAmount: amount,
  months: z.coerce
    .number({ error: monthCount })
    .int(monthCount)
    .min(MIN_MONTHS, monthCount)
    .max(MAX_MONTHS, monthCount),
  monthlyFee: z.coerce
    .number({ error: "Phí không hợp lệ" })
    .int("Phí không hợp lệ")
    .min(0, "Phí không hợp lệ"),
  startDate: dateKey,
  paidCount: count,
  walletId: objectId("Cần chọn ví"),
  categoryId: objectId("Cần chọn danh mục"),
});

/** Every period has to pay at least 1 đồng of principal. */
const coversEveryMonth = (plan: { totalAmount: number; months: number }) =>
  plan.totalAmount >= plan.months;
const TOO_SMALL = "Số tiền quá nhỏ so với số tháng";

export const installmentCreateSchema = planFields
  .refine(coversEveryMonth, TOO_SMALL)
  .refine((plan) => plan.paidCount < plan.months, "Số kỳ đã trả phải nhỏ hơn số tháng");

export const installmentUpdateSchema = planFields
  .extend({ id: planId, previousPaidCount: count })
  .refine(coversEveryMonth, TOO_SMALL)
  .refine((plan) => plan.paidCount <= plan.months, "Số kỳ đã trả không được quá số tháng");

export const installmentConfirmSchema = z.object({
  id: planId,
  period: count.min(1, "Số kỳ không hợp lệ"),
  amount: amount.optional(),
  date: dateKey.optional(),
});

export const installmentSettleSchema = z.object({
  id: planId,
  paidCount: count,
  amount,
  date: dateKey,
});

export const installmentIdSchema = z.object({ id: planId });
