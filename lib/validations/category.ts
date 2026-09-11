import { z } from "zod";

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Tên danh mục bắt buộc").max(80),
  kind: z.enum(["income", "expense"]),
  icon: z.string().min(1),
  color: z.string().min(1),
  parentId: z.string().nullable().optional(),
});

export const categoryUpdateSchema = categorySchema.extend({
  id: z.string().min(1),
});

export const categoryReorderSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      parentId: z.string().nullable(),
      sortOrder: z.number().int().min(0),
    })
  ),
});
