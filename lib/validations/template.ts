import { z } from "zod";
import { objectId, positiveAmount } from "@/lib/validations/fields";

export const TEMPLATE_MAX = 30;
/** One row of shortcuts on the overview. */
export const TEMPLATE_HOME_MAX = 3;

const id = objectId("Không tìm thấy mẫu");

export const templateSchema = z.object({
  name: z
    .string({ error: "Tên bắt buộc" })
    .trim()
    .min(1, "Tên bắt buộc")
    .max(40, "Tên tối đa 40 ký tự"),
  type: z.enum(["income", "expense"]),
  amount: positiveAmount,
  walletId: objectId("Cần chọn ví"),
  categoryId: objectId("Cần chọn danh mục"),
  onHome: z.boolean().default(false),
});

export const templateUpdateSchema = templateSchema.extend({ id });

export const templateIdSchema = z.object({ id });
