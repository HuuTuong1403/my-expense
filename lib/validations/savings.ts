import { z } from "zod";

export const createSavingsAccountSchema = z
  .object({
    name: z.string().trim().min(1, "Tên sổ bắt buộc").max(80),
    bankName: z.string().trim().max(80).optional().default(""),
    interestRate: z.coerce.number().min(0, "Lãi suất không hợp lệ").max(100),
    termMonths: z.coerce
      .number()
      .int()
      .min(1, "Kỳ hạn tối thiểu 1 tháng")
      .max(120),
    startDate: z.string().min(1, "Ngày gửi bắt buộc"),
    sourceWalletId: z.string().optional().default(""),
    initialDeposit: z.coerce.number().min(0, "Số tiền không hợp lệ"),
    note: z.string().trim().max(500).optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (value.initialDeposit > 0 && !value.sourceWalletId) {
      ctx.addIssue({
        code: "custom",
        message: "Chọn ví nguồn để gửi tiền",
        path: ["sourceWalletId"],
      });
    }
  });

export const depositSavingsSchema = z.object({
  id: z.string().min(1),
  sourceWalletId: z.string().min(1, "Chọn ví nguồn"),
  amount: z.coerce.number().positive("Số tiền phải lớn hơn 0"),
  occurredAt: z.string().min(1).optional(),
  note: z.string().trim().max(500).optional().default(""),
});

export const withdrawSavingsSchema = z.object({
  id: z.string().min(1),
  toWalletId: z.string().min(1, "Chọn ví nhận"),
  amount: z.coerce.number().positive("Số tiền phải lớn hơn 0"),
  occurredAt: z.string().min(1).optional(),
  note: z.string().trim().max(500).optional().default(""),
});

export const closeSavingsAccountSchema = z.object({
  id: z.string().min(1),
  toWalletId: z.string().min(1, "Chọn ví nhận"),
  occurredAt: z.string().min(1).optional(),
  note: z.string().trim().max(500).optional().default(""),
});
