import { z } from "zod";

export const transactionSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    amount: z.coerce.number().positive("Số tiền phải lớn hơn 0"),
    walletId: z.string().optional().nullable(),
    fromWalletId: z.string().optional().nullable(),
    toWalletId: z.string().optional().nullable(),
    categoryId: z.string().optional().nullable(),
    occurredAt: z.string().min(1, "Ngày bắt buộc"),
    note: z.string().max(1000).optional().default(""),
    receiptUrl: z.string().optional().nullable(),
    receiptPublicId: z.string().optional().nullable(),
  })
  .superRefine((value, ctx) => {
    if (Boolean(value.receiptUrl) !== Boolean(value.receiptPublicId)) {
      ctx.addIssue({
        code: "custom",
        message: "Ảnh hoá đơn không hợp lệ",
        path: ["receiptUrl"],
      });
    }
    if (value.type === "transfer") {
      if (!value.fromWalletId || !value.toWalletId) {
        ctx.addIssue({
          code: "custom",
          message: "Cần chọn ví nguồn và ví đích",
          path: ["fromWalletId"],
        });
      }
      if (value.fromWalletId && value.fromWalletId === value.toWalletId) {
        ctx.addIssue({
          code: "custom",
          message: "Hai ví phải khác nhau",
          path: ["toWalletId"],
        });
      }
    } else {
      if (!value.walletId) {
        ctx.addIssue({ code: "custom", message: "Cần chọn ví", path: ["walletId"] });
      }
      if (!value.categoryId) {
        ctx.addIssue({
          code: "custom",
          message: "Cần chọn danh mục",
          path: ["categoryId"],
        });
      }
    }
  });

export const transactionUpdateSchema = transactionSchema.and(
  z.object({ id: z.string().min(1) })
);

export const transactionListSchema = z.object({
  period: z
    .enum([
      "this-month",
      "last-month",
      "this-quarter",
      "last-quarter",
      "this-year",
      "last-year",
      "custom",
      "all",
    ])
    .default("this-month"),
  from: z.string().optional(),
  to: z.string().optional(),
  keyword: z.string().optional(),
  walletId: z.string().optional(),
  categoryIds: z.array(z.string().min(1)).max(100).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const bulkDeleteSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
});

export const transactionIdsByDaySchema = transactionListSchema
  .omit({ cursor: true, limit: true })
  .extend({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ"),
  });

export const calendarStatsSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  keyword: z.string().optional(),
  walletId: z.string().optional(),
  categoryIds: z.array(z.string().min(1)).max(100).optional(),
});

export type TransactionInput = z.input<typeof transactionSchema>;

export const BULK_MAX_ROWS = 50;

export const bulkCreateSchema = z.object({
  rows: z.array(z.unknown()).min(1).max(BULK_MAX_ROWS),
});

export const bulkUpdateSchema = z
  .object({
    ids: z
      .array(z.string().min(1))
      .min(1, "Chưa chọn giao dịch")
      .max(500, "Chỉ sửa tối đa 500 giao dịch mỗi lần"),
    categoryId: z.string().min(1).optional(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ")
      .optional(),
    note: z
      .object({
        mode: z.enum(["replace", "append"]),
        text: z.string().max(1000),
      })
      .optional(),
  })
  .refine((value) => value.categoryId || value.date || value.note, {
    message: "Chưa chọn trường cần sửa",
  });
