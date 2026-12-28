import { z } from "zod";

export const objectId = (message: string) =>
  z.string({ error: message }).regex(/^[0-9a-f]{24}$/i, message);

export const positiveAmount = z.coerce
  .number({ error: "Số tiền không hợp lệ" })
  .positive("Số tiền phải lớn hơn 0");

/** A real calendar day written as YYYY-MM-DD. */
export const dateKey = z
  .string({ error: "Ngày không hợp lệ" })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, "Ngày không hợp lệ");
