import { z } from "zod";

export const walletSchema = z.object({
  name: z.string().trim().min(1, "Tên ví bắt buộc").max(80),
  type: z.enum(["cash", "bank", "ewallet", "credit"]),
  icon: z.string().min(1),
  color: z.string().min(1),
  initialBalance: z.coerce.number(),
  includeInTotal: z.boolean().optional(),
});

export const walletUpdateSchema = walletSchema.extend({
  id: z.string().min(1),
});

export const transferSchema = z.object({
  fromWalletId: z.string().min(1),
  toWalletId: z.string().min(1),
  amount: z.coerce.number().positive("Số tiền phải lớn hơn 0"),
  occurredAt: z.string().min(1),
  note: z.string().max(500).optional(),
});
