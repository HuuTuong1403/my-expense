import { z } from "zod";
import { cleanPerson, personKey } from "@/lib/debt";
import { FUND } from "@/lib/group-split";
import { dateKey, objectId } from "@/lib/validations/fields";

const INVALID = "Dữ liệu không hợp lệ";
const BAD_FUND = "Mức góp quỹ không hợp lệ";
const PEOPLE = "Nhóm cần từ 2 đến 20 người";

/** The bound of the app's money keypad: 12 digits. */
const MAX_AMOUNT = 999_999_999_999;
const MAX_MEMBERS = 20;

/** Whole VND. Not coerced: null or "" must not turn into 0. */
const money = (message: string) =>
  z.number({ error: message }).int(message).min(0, message).max(MAX_AMOUNT, message);

const amount = money("Số tiền không hợp lệ");
const id = objectId(INVALID);
const version = z.number({ error: INVALID }).int(INVALID).min(0, INVALID);

// ---- The owner's form

const memberName = z
  .string({ error: "Nhập tên từng người" })
  .transform(cleanPerson)
  .pipe(z.string().min(1, "Nhập tên từng người").max(30, "Tên tối đa 30 ký tự"));

const groupFields = z.object(
  {
    name: z
      .string({ error: "Nhập tên nhóm" })
      .trim()
      .min(1, "Nhập tên nhóm")
      .max(60, "Tên nhóm tối đa 60 ký tự"),
    members: z
      .array(z.object({ id: id.optional(), name: memberName }, { error: INVALID }), {
        error: INVALID,
      })
      .min(2, PEOPLE)
      .max(MAX_MEMBERS, PEOPLE)
      .refine(
        (members) => new Set(members.map((member) => personKey(member.name))).size === members.length,
        "Tên trong nhóm không được trùng",
      ),
    fundEnabled: z.boolean({ error: INVALID }),
    fundPerPerson: money(BAD_FUND),
  },
  { error: INVALID },
);

const hasContribution = (group: { fundEnabled: boolean; fundPerPerson: number }) =>
  !group.fundEnabled || group.fundPerPerson > 0;
const NO_CONTRIBUTION = "Nhập mức góp quỹ lớn hơn 0";

export const groupCreateSchema = groupFields.refine(hasContribution, NO_CONTRIBUTION);

export const groupUpdateSchema = groupFields
  .extend({ id, settingsVersion: version })
  .refine(hasContribution, NO_CONTRIBUTION);

export const groupModeSchema = z.object(
  { id, mode: z.enum(["read", "edit"], { error: INVALID }) },
  { error: INVALID },
);

export const groupReleaseSchema = z.object({ id, memberId: id }, { error: INVALID });

export const groupIdSchema = z.object({ id }, { error: INVALID });

// ---- The shared sheet, open to people who are not signed in

/** A link token is 22 characters; anything much longer is not one. */
const token = z.string().min(1).max(64);

/** Exactly one of the two: strict, so that both at once is refused. */
export const groupRefSchema = z.union([
  z.strictObject({ groupId: id }),
  z.strictObject({ token }),
]);

export const claimSchema = z.object({ token, memberId: id });

const payer = z.union([id, z.literal(FUND)]).nullable();
const what = z.string().trim().max(200);

/**
 * Typed cells by member id. Checked by hand: z.record drops a `__proto__` key
 * without a word instead of refusing it.
 */
const shares = z
  .custom<Record<string, unknown>>((value) => {
    if (typeof value !== "object" || value === null) return false;
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const keys = Object.keys(value);
    return keys.length <= MAX_MEMBERS && keys.every((key) => id.safeParse(key).success);
  })
  .pipe(z.record(z.string(), amount));

export const addRowSchema = z.object({
  ref: groupRefSchema,
  row: z.object({ id, date: dateKey, payer, what, amount, shares }),
});

const cellChange = z.discriminatedUnion("field", [
  z.object({ field: z.literal("date"), value: dateKey }),
  z.object({ field: z.literal("what"), value: what }),
  z.object({ field: z.literal("payer"), value: payer }),
  z.object({ field: z.literal("amount"), value: amount }),
  // `value` must be there; null hands the cell back to the automatic split.
  z.object({ field: z.literal("share"), memberId: id, value: amount.nullable() }),
]);

export const setCellSchema = z.object({ ref: groupRefSchema, rowId: id, change: cellChange });

export const deleteRowSchema = z.object({ ref: groupRefSchema, rowId: id });
