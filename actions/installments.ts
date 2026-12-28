"use server";

import { revalidatePath } from "next/cache";
import { toVnDateKey } from "@/lib/date-range";
import {
  INSTALLMENT_CATEGORY,
  endDateOf,
  paymentOf,
  pendingPeriods,
  periodDate,
  remainingPrincipal,
  remainingTotal,
} from "@/lib/installment";
import {
  PAYOFF_NOTE_SUFFIX,
  recordPeriod,
  settle,
  type InstallmentDoc,
} from "@/lib/installment-records";
import { checkReferences, findInvalidReference } from "@/lib/money-references";
import { ensureCategory } from "@/lib/seed-defaults";
import { serializeDoc } from "@/lib/serialize";
import { fail, ok, requireUserId } from "@/lib/session";
import {
  INSTALLMENT_MAX_PLANS,
  installmentConfirmSchema,
  installmentCreateSchema,
  installmentIdSchema,
  installmentSettleSchema,
  installmentUpdateSchema,
} from "@/lib/validations/installment";
import { Category } from "@/models/category";
import { Installment } from "@/models/installment";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import type { InstallmentClient, InstallmentOverview } from "@/types";

const INVALID = "Dữ liệu không hợp lệ";
const NOT_FOUND = "Không tìm thấy khoản trả góp";
const ALREADY_DONE = "Kỳ này đã được xử lý";
const NOT_DUE = "Kỳ này chưa đến hạn";
const CHANGED = "Khoản này vừa thay đổi, hãy mở lại để sửa";
const LOCKED = "Khoản đã có giao dịch nên không đổi được số tiền, số tháng và ngày bắt đầu";
const SETTLED = "Khoản đã tất toán, hãy mở lại trước khi sửa số tiền hoặc số kỳ";
const FUTURE_DATE = "Ngày ghi không được sau hôm nay";

const todayKey = () => toVnDateKey(new Date());

function revalidateMoney() {
  for (const path of ["/", "/transactions", "/wallets", "/budgets", "/reports", "/installments"]) {
    revalidatePath(path);
  }
}

async function findPlan(userId: string, id: string): Promise<InstallmentDoc | null> {
  return (await Installment.findOne({ _id: id, userId }).lean()) as unknown as InstallmentDoc | null;
}

/** The message when the plan's wallet or category can no longer take an expense. */
async function findPlanIssue(userId: string, plan: InstallmentDoc): Promise<string | null> {
  const invalid = await findInvalidReference(userId, {
    type: "expense",
    walletId: plan.walletId,
    categoryId: plan.categoryId,
  });
  if (!invalid) {
    return null;
  }
  return invalid === "wallet"
    ? "Ví không còn dùng được, hãy sửa khoản trả góp"
    : "Danh mục không còn dùng được, hãy sửa khoản trả góp";
}

/** What to do when the period to be booked already has a transaction. */
async function leftoverMessage(userId: string, plan: InstallmentDoc, period: number) {
  const row = await Transaction.findOne({
    userId,
    installmentId: plan._id,
    installmentPeriod: period,
  })
    .select("note")
    .lean();
  // A payoff restored after reopening: raising paidCount would be wrong.
  return row?.note?.endsWith(PAYOFF_NOTE_SUFFIX)
    ? "Khoản này còn giao dịch tất toán. Hãy xoá giao dịch đó trước."
    : `Kỳ ${period} đã có giao dịch. Hãy sửa số kỳ đã trả của khoản này thành ${period}.`;
}

export async function listInstallmentsAction() {
  const userId = await requireUserId();
  const [plans, wallets, categories] = await Promise.all([
    Installment.find({ userId }).sort({ createdAt: 1 }).lean(),
    Wallet.find({ userId }).select("name").lean(),
    Category.find({ userId }).select("name icon color").lean(),
  ]);
  const recordedIds = plans.length
    ? await Transaction.find({
        userId,
        installmentId: { $in: plans.map((plan) => plan._id) },
      }).distinct("installmentId")
    : [];
  const walletMap = new Map(wallets.map((item) => [String(item._id), item]));
  const categoryMap = new Map(categories.map((item) => [String(item._id), item]));
  const locked = new Set(recordedIds.map(String));
  const today = todayKey();

  const items = plans.map((doc): InstallmentClient => {
    const plan = serializeDoc<InstallmentClient>(doc);
    const category = categoryMap.get(plan.categoryId);
    const active = plan.status === "active";
    const next = plan.paidCount + 1;
    return {
      ...plan,
      endDate: endDateOf(plan.startDate, plan.months),
      nextDate: active ? periodDate(plan.startDate, next) : null,
      nextAmount: active ? paymentOf(plan, next) : 0,
      remainingPrincipal: active ? remainingPrincipal(plan, plan.paidCount) : 0,
      remainingTotal: active ? remainingTotal(plan, plan.paidCount) : 0,
      pendingCount: active ? pendingPeriods(plan, plan.paidCount, today) : 0,
      locked: locked.has(plan.id),
      walletName: walletMap.get(plan.walletId)?.name,
      categoryName: category?.name,
      categoryIcon: category?.icon,
      categoryColor: category?.color,
    };
  });
  // Active plans by next due date, completed ones (no next date) at the end.
  const sortKey = (item: InstallmentClient) => item.nextDate ?? "9999-99-99";
  items.sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));

  const overview: InstallmentOverview = {
    today,
    items,
    remainingTotal: items.reduce((sum, item) => sum + item.remainingTotal, 0),
    nextTotal: items.reduce((sum, item) => sum + item.nextAmount, 0),
  };
  return ok(overview);
}

export async function createInstallmentAction(input: unknown) {
  const parsed = installmentCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const invalid = await checkReferences(userId, { ...parsed.data, type: "expense" });
  if (invalid) {
    return fail(invalid);
  }
  if ((await Installment.countDocuments({ userId })) >= INSTALLMENT_MAX_PLANS) {
    return fail(`Tối đa ${INSTALLMENT_MAX_PLANS} khoản trả góp`);
  }

  await Installment.create({ ...parsed.data, userId });
  revalidateMoney();
  return ok();
}

export async function updateInstallmentAction(input: unknown) {
  const parsed = installmentUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, previousPaidCount, ...fields } = parsed.data;
  const plan = await findPlan(userId, id);
  if (!plan) {
    return fail(NOT_FOUND);
  }
  if (plan.paidCount !== previousPaidCount) {
    return fail(CHANGED);
  }

  const settled = plan.settledDate !== null;
  const reshaped =
    fields.totalAmount !== plan.totalAmount ||
    fields.months !== plan.months ||
    fields.startDate !== plan.startDate;
  if (settled && (reshaped || fields.paidCount !== plan.paidCount)) {
    return fail(SETTLED);
  }
  if (reshaped && (await Transaction.exists({ userId, installmentId: plan._id }))) {
    return fail(LOCKED);
  }
  if (fields.paidCount < plan.paidCount) {
    const latest = await Transaction.findOne({
      userId,
      installmentId: plan._id,
      installmentPeriod: { $gt: fields.paidCount },
    })
      .sort({ installmentPeriod: -1 })
      .lean();
    if (latest) {
      return fail(`Hãy xoá giao dịch của kỳ ${latest.installmentPeriod} trước`);
    }
  }
  const status = settled || fields.paidCount >= fields.months ? "completed" : "active";
  // A finished plan may outlive its wallet or category and still be renamed.
  const untouched =
    status === "completed" &&
    fields.walletId === String(plan.walletId) &&
    fields.categoryId === String(plan.categoryId);
  if (!untouched) {
    const invalid = await checkReferences(userId, { ...fields, type: "expense" });
    if (invalid) {
      return fail(invalid);
    }
  }

  const updated = await Installment.updateOne(
    { _id: plan._id, userId, paidCount: previousPaidCount, status: plan.status },
    { $set: { ...fields, status } },
  );
  if (updated.matchedCount === 0) {
    return fail(CHANGED);
  }
  revalidateMoney();
  return ok();
}

export async function confirmInstallmentAction(input: unknown) {
  const parsed = installmentConfirmSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, period, amount, date } = parsed.data;
  const today = todayKey();
  const plan = await findPlan(userId, id);
  if (!plan) {
    return fail(NOT_FOUND);
  }
  if (plan.status !== "active" || period <= plan.paidCount) {
    return fail(ALREADY_DONE);
  }
  if (
    period !== plan.paidCount + 1 ||
    period > plan.months ||
    periodDate(plan.startDate, period) > today
  ) {
    return fail(NOT_DUE);
  }
  if (date && date > today) {
    return fail(FUTURE_DATE);
  }
  const issue = await findPlanIssue(userId, plan);
  if (issue) {
    return fail(issue);
  }

  const result = await recordPeriod({ userId, id }, period, { amount, date });
  if (result === "has-transaction") {
    return fail(await leftoverMessage(userId, plan, period));
  }
  if (result === "already-done") {
    return fail(ALREADY_DONE);
  }
  revalidateMoney();
  return ok();
}

export async function settleInstallmentAction(input: unknown) {
  const parsed = installmentSettleSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, ...payment } = parsed.data;
  const plan = await findPlan(userId, id);
  if (!plan) {
    return fail(NOT_FOUND);
  }
  if (plan.status !== "active" || plan.paidCount !== payment.paidCount) {
    return fail(ALREADY_DONE);
  }
  if (payment.date > todayKey()) {
    return fail(FUTURE_DATE);
  }
  const issue = await findPlanIssue(userId, plan);
  if (issue) {
    return fail(issue);
  }

  const result = await settle({ userId, id }, payment);
  if (result === "has-transaction") {
    return fail(await leftoverMessage(userId, plan, payment.paidCount + 1));
  }
  if (result === "already-done") {
    return fail(ALREADY_DONE);
  }
  revalidateMoney();
  return ok();
}

/** Undoes an early payoff whose transaction has been deleted. */
export async function reopenInstallmentAction(input: unknown) {
  const parsed = installmentIdSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const plan = await findPlan(userId, parsed.data.id);
  if (!plan) {
    return fail(NOT_FOUND);
  }
  if (plan.settledDate === null) {
    return ok();
  }
  // The payoff was booked as the period after the last paid one.
  const payoff = await Transaction.exists({
    userId,
    installmentId: plan._id,
    installmentPeriod: plan.paidCount + 1,
  });
  if (payoff) {
    return fail("Hãy xoá giao dịch tất toán trước");
  }

  await Installment.updateOne(
    { _id: plan._id, userId, settledDate: plan.settledDate },
    { $set: { status: "active", settledDate: null } },
  );
  revalidateMoney();
  return ok();
}

export async function deleteInstallmentAction(input: unknown) {
  const parsed = installmentIdSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const deleted = await Installment.deleteOne({ _id: parsed.data.id, userId });
  if (deleted.deletedCount === 0) {
    return fail(NOT_FOUND);
  }
  revalidateMoney();
  return ok();
}

/** For accounts created before the category was part of the defaults. */
export async function ensureInstallmentCategoryAction() {
  const userId = await requireUserId();
  const categoryId = await ensureCategory(userId, INSTALLMENT_CATEGORY);
  return ok({ categoryId });
}
