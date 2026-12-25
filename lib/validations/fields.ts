import { z } from "zod";

export const objectId = (message: string) =>
  z.string({ error: message }).regex(/^[0-9a-f]{24}$/i, message);

export const positiveAmount = z.coerce
  .number({ error: "Số tiền không hợp lệ" })
  .positive("Số tiền phải lớn hơn 0");
