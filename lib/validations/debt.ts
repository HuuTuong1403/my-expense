import { z } from "zod";
import { cleanPerson } from "@/lib/debt";
import { dateKey, objectId, positiveAmount } from "@/lib/validations/fields";

const NO_PERSON = "Nhập tên người vay hoặc cho vay";

const debtId = objectId("Không tìm thấy khoản nợ");
const amount = positiveAmount.int("Số tiền phải là số nguyên");
const paidAmount = z.coerce.number().int().min(0);
const walletId = objectId("Ví không hợp lệ").nullable();

const debtFields = z.object({
  person: z
    .string({ error: NO_PERSON })
    .transform(cleanPerson)
    .pipe(z.string().min(1, NO_PERSON).max(60, "Tên tối đa 60 ký tự")),
  amount,
  date: dateKey,
  dueDate: dateKey.nullable(),
  walletId,
  note: z.string().trim().max(200, "Ghi chú tối đa 200 ký tự"),
});

const dueAfterDate = (debt: { date: string; dueDate: string | null }) =>
  debt.dueDate === null || debt.dueDate >= debt.date;
const EARLY_DUE = "Ngày hẹn trả không được trước ngày vay";

export const debtCreateSchema = debtFields
  .extend({ direction: z.enum(["lend", "borrow"]) })
  .refine(dueAfterDate, EARLY_DUE);

export const debtUpdateSchema = debtFields
  .extend({ id: debtId, paidAmount })
  .refine(dueAfterDate, EARLY_DUE);

export const debtPaySchema = z.object({
  id: debtId,
  paidAmount,
  amount,
  date: dateKey,
  walletId,
});

export const debtPaymentRemoveSchema = z.object({
  id: debtId,
  paymentId: objectId("Dữ liệu không hợp lệ"),
});

export const debtIdSchema = z.object({ id: debtId });
