"use server";

import { revalidatePath } from "next/cache";
import { toVnDateKey } from "@/lib/date-range";
import { MAX_DEBTS, MAX_PAYMENTS } from "@/lib/debt";
import { createDebt, payDebt, removeDebt, removePayment, updateDebt } from "@/lib/debt-records";
import { isUsableWallet } from "@/lib/money-references";
import { serializeDoc } from "@/lib/serialize";
import { fail, ok, requireUserId } from "@/lib/session";
import {
  debtCreateSchema,
  debtIdSchema,
  debtPaymentRemoveSchema,
  debtPaySchema,
  debtUpdateSchema,
} from "@/lib/validations/debt";
import { Debt } from "@/models/debt";
import { Wallet } from "@/models/wallet";
import type { DebtClient, DebtOverview } from "@/types";

const INVALID = "Dữ liệu không hợp lệ";
const NOT_FOUND = "Không tìm thấy khoản nợ";
const CHANGED = "Khoản này vừa thay đổi, hãy kiểm tra lại";
const BAD_WALLET = "Ví không hợp lệ";
const FUTURE_DATE = "Ngày vay không được sau hôm nay";

const todayKey = () => toVnDateKey(new Date());

function revalidateMoney() {
  for (const path of ["/", "/transactions", "/wallets", "/debts"]) {
    revalidatePath(path);
  }
}

export async function listDebtsAction() {
  const userId = await requireUserId();
  const [debts, wallets] = await Promise.all([
    Debt.find({ userId }).sort({ createdAt: -1, _id: -1 }).lean(),
    Wallet.find({ userId }).select("name type isArchived").lean(),
  ]);
  const walletMap = new Map(wallets.map((item) => [String(item._id), item]));
  const walletOf = (id: string | null) => (id ? walletMap.get(id) : undefined);

  const items = debts.map((doc): DebtClient => {
    const debt = serializeDoc<DebtClient>(doc);
    const wallet = walletOf(debt.walletId);
    return {
      ...debt,
      walletName: wallet?.name,
      walletUsable: !!wallet && !wallet.isArchived && wallet.type !== "savings",
      payments: debt.payments.map((payment) => ({
        ...payment,
        walletName: walletOf(payment.walletId)?.name,
      })),
      remaining: debt.amount - debt.paidAmount,
    };
  });

  const overview: DebtOverview = { today: todayKey(), items };
  return ok(overview);
}

export async function createDebtAction(input: unknown) {
  const parsed = debtCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { date, walletId } = parsed.data;
  if (date > todayKey()) {
    return fail(FUTURE_DATE);
  }
  if (walletId && !(await isUsableWallet(userId, walletId))) {
    return fail(BAD_WALLET);
  }
  if ((await Debt.countDocuments({ userId })) >= MAX_DEBTS) {
    return fail(`Tối đa ${MAX_DEBTS} khoản nợ`);
  }

  await createDebt(userId, parsed.data);
  revalidateMoney();
  return ok();
}

export async function updateDebtAction(input: unknown) {
  const parsed = debtUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, paidAmount, ...fields } = parsed.data;
  const debt = await Debt.findOne({ _id: id, userId }).lean();
  if (!debt) {
    return fail(NOT_FOUND);
  }
  if (debt.paidAmount !== paidAmount) {
    return fail(CHANGED);
  }
  if (fields.date > todayKey()) {
    return fail(FUTURE_DATE);
  }
  if (fields.amount < paidAmount) {
    return fail("Số tiền không được nhỏ hơn số đã trả");
  }
  if (debt.payments.some((payment) => payment.date < fields.date)) {
    return fail("Ngày vay không được sau lần trả đầu tiên");
  }
  // The wallet the debt already has may be archived by now and can stay.
  const oldWalletId = debt.walletId ? String(debt.walletId) : null;
  if (
    fields.walletId &&
    fields.walletId !== oldWalletId &&
    !(await isUsableWallet(userId, fields.walletId))
  ) {
    return fail(BAD_WALLET);
  }

  if ((await updateDebt({ userId, id }, paidAmount, fields)) === "changed") {
    return fail(CHANGED);
  }
  revalidateMoney();
  return ok();
}

/** Pays part of what is left, or all of it to settle the debt. */
export async function payDebtAction(input: unknown) {
  const parsed = debtPaySchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, ...payment } = parsed.data;
  const debt = await Debt.findOne({ _id: id, userId }).lean();
  if (!debt) {
    return fail(NOT_FOUND);
  }
  // First, so that a second tap on settling does not complain about the amount.
  if (debt.paidAmount !== payment.paidAmount) {
    return fail(CHANGED);
  }
  if (payment.amount > debt.amount - debt.paidAmount) {
    return fail("Số tiền trả không được quá số còn nợ");
  }
  if (debt.payments.length >= MAX_PAYMENTS) {
    return fail(`Tối đa ${MAX_PAYMENTS} lần trả cho mỗi khoản`);
  }
  if (payment.date < debt.date || payment.date > todayKey()) {
    return fail("Ngày trả phải từ ngày vay đến hôm nay");
  }
  if (payment.walletId && !(await isUsableWallet(userId, payment.walletId))) {
    return fail(BAD_WALLET);
  }

  if ((await payDebt({ userId, id }, payment)) === "changed") {
    return fail(CHANGED);
  }
  revalidateMoney();
  return ok();
}

export async function removeDebtPaymentAction(input: unknown) {
  const parsed = debtPaymentRemoveSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, paymentId } = parsed.data;
  if (!(await Debt.exists({ _id: id, userId }))) {
    return fail(NOT_FOUND);
  }
  if ((await removePayment({ userId, id }, paymentId)) === "changed") {
    return fail(CHANGED);
  }
  revalidateMoney();
  return ok();
}

export async function deleteDebtAction(input: unknown) {
  const parsed = debtIdSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  // For a delete, "changed" can only mean there is no such debt.
  if ((await removeDebt({ userId, id: parsed.data.id })) === "changed") {
    return fail(NOT_FOUND);
  }
  revalidateMoney();
  return ok();
}
