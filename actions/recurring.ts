"use server";

import { revalidatePath } from "next/cache";
import { toVnDateKey } from "@/lib/date-range";
import {
  dueDates,
  firstOnOrAfter,
  monthlyEquivalent,
  occurredAtOf,
} from "@/lib/recurrence";
import {
  findRuleIssue,
  recordOccurrence,
  runDueRules,
  skipOccurrence,
  type RuleDoc,
} from "@/lib/recurring-runner";
import { serializeDoc } from "@/lib/serialize";
import { purgeDeletedQuietly } from "@/lib/deleted-transactions";
import { fail, ok, requireUserId } from "@/lib/session";
import {
  RECURRING_MAX_RULES,
  recurringConfirmSchema,
  recurringCreateSchema,
  recurringDeleteSchema,
  recurringSkipSchema,
  recurringStatusSchema,
  recurringUpdateSchema,
} from "@/lib/validations/recurring";
import { Category } from "@/models/category";
import { RecurringRule } from "@/models/recurring-rule";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import type {
  CategoryKind,
  RecurringIssue,
  RecurringOverview,
  RecurringRuleClient,
} from "@/types";

const INVALID = "Dữ liệu không hợp lệ";
const NOT_FOUND = "Không tìm thấy khoản định kỳ";
const ALREADY_DONE = "Kỳ này đã được xử lý";
const NOT_DUE = "Kỳ này chưa đến hạn";
const CHANGED = "Khoản này vừa thay đổi, hãy mở lại để sửa";

// What does not fit in one request stays due and is picked up by the next run.
const RUN_BUDGET_MS = 8_000;

const todayKey = () => toVnDateKey(new Date());

function issueMessage(issue: Exclude<RecurringIssue, null>): string {
  return issue === "wallet"
    ? "Ví không còn dùng được, hãy sửa khoản định kỳ"
    : "Danh mục không còn dùng được, hãy sửa khoản định kỳ";
}

function revalidateMoney() {
  for (const path of ["/", "/transactions", "/wallets", "/budgets", "/reports", "/recurring"]) {
    revalidatePath(path);
  }
}

async function findRule(userId: string, id: string): Promise<RuleDoc | null> {
  return (await RecurringRule.findOne({ _id: id, userId }).lean()) as unknown as RuleDoc | null;
}

async function checkReferences(
  userId: string,
  input: { type: CategoryKind; walletId: string; categoryId: string },
): Promise<string | null> {
  const [wallet, category] = await Promise.all([
    Wallet.exists({
      _id: input.walletId,
      userId,
      isArchived: false,
      type: { $ne: "savings" },
    }),
    Category.exists({ _id: input.categoryId, userId, kind: input.type }),
  ]);
  if (!wallet) {
    return "Ví không hợp lệ";
  }
  return category ? null : "Danh mục không hợp lệ";
}

const runForUser = (userId: string) =>
  runDueRules({ userId, today: todayKey(), deadline: Date.now() + RUN_BUDGET_MS });

export async function listRecurringAction() {
  const userId = await requireUserId();
  const [rules, wallets, categories] = await Promise.all([
    RecurringRule.find({ userId }).sort({ nextDate: 1, createdAt: 1 }).lean(),
    Wallet.find({ userId }).select("name").lean(),
    Category.find({ userId }).select("name icon color").lean(),
  ]);
  const walletMap = new Map(wallets.map((item) => [String(item._id), item]));
  const categoryMap = new Map(categories.map((item) => [String(item._id), item]));
  const today = todayKey();
  const overview: RecurringOverview = {
    today,
    rules: [],
    monthlyIncome: 0,
    monthlyExpense: 0,
  };

  for (const doc of rules) {
    const rule = serializeDoc<RecurringRuleClient>(doc);
    const category = categoryMap.get(rule.categoryId);
    const active = rule.status === "active";
    if (active) {
      const monthly = monthlyEquivalent(rule.amount, rule.frequency);
      if (rule.type === "income") {
        overview.monthlyIncome += monthly;
      } else {
        overview.monthlyExpense += monthly;
      }
    }
    overview.rules.push({
      ...rule,
      walletName: walletMap.get(rule.walletId)?.name,
      categoryName: category?.name,
      categoryIcon: category?.icon,
      categoryColor: category?.color,
      pendingCount: active && rule.mode === "confirm" ? dueDates(rule, today).length : 0,
    });
  }
  return ok(overview);
}

export async function createRecurringAction(input: unknown) {
  const parsed = recurringCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  if (parsed.data.startDate < todayKey()) {
    return fail("Ngày bắt đầu phải từ hôm nay trở đi");
  }
  const invalid = await checkReferences(userId, parsed.data);
  if (invalid) {
    return fail(invalid);
  }
  if ((await RecurringRule.countDocuments({ userId })) >= RECURRING_MAX_RULES) {
    return fail(`Tối đa ${RECURRING_MAX_RULES} khoản định kỳ`);
  }

  await RecurringRule.create({
    ...parsed.data,
    userId,
    nextDate: parsed.data.startDate,
  });
  const { created } = await runForUser(userId);
  revalidateMoney();
  return ok({ created });
}

export async function updateRecurringAction(input: unknown) {
  const parsed = recurringUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, nextDate, previousNextDate, ...fields } = parsed.data;
  const rule = await findRule(userId, id);
  if (!rule) {
    return fail(NOT_FOUND);
  }
  if (rule.nextDate !== previousNextDate) {
    return fail(CHANGED);
  }
  const invalid = await checkReferences(userId, fields);
  if (invalid) {
    return fail(invalid);
  }

  const rescheduled = fields.frequency !== rule.frequency || nextDate !== rule.nextDate;
  if (rescheduled) {
    if (nextDate < todayKey()) {
      return fail("Kỳ tiếp theo phải từ hôm nay trở đi");
    }
    // Would hit the unique index on every later run.
    if (await Transaction.exists({ userId, recurringId: rule._id, recurringDate: nextDate })) {
      return fail("Kỳ ngày này đã được ghi");
    }
  }

  const updated = await RecurringRule.updateOne(
    { _id: rule._id, userId, nextDate: previousNextDate },
    {
      $set: {
        ...fields,
        issue: null,
        ...(rescheduled ? { startDate: nextDate, nextDate } : {}),
      },
    },
  );
  if (updated.matchedCount === 0) {
    return fail(CHANGED);
  }
  const { created } = await runForUser(userId);
  revalidateMoney();
  return ok({ created });
}

export async function setRecurringStatusAction(input: unknown) {
  const parsed = recurringStatusSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const rule = await findRule(userId, parsed.data.id);
  if (!rule) {
    return fail(NOT_FOUND);
  }
  if (rule.status === parsed.data.status) {
    return ok({ created: 0 });
  }

  if (parsed.data.status === "paused") {
    await RecurringRule.updateOne({ _id: rule._id, userId }, { $set: { status: "paused" } });
    revalidatePath("/recurring");
    return ok({ created: 0 });
  }

  const issue = await findRuleIssue(rule);
  if (issue) {
    return fail(issueMessage(issue));
  }
  // The stored date wins when it is later: today's period may already be done.
  const upcoming = firstOnOrAfter(rule.startDate, rule.frequency, todayKey());
  await RecurringRule.updateOne(
    { _id: rule._id, userId, status: "paused", nextDate: rule.nextDate },
    {
      $set: {
        status: "active",
        issue: null,
        nextDate: rule.nextDate > upcoming ? rule.nextDate : upcoming,
      },
    },
  );
  const { created } = await runForUser(userId);
  revalidateMoney();
  return ok({ created });
}

export async function deleteRecurringAction(input: unknown) {
  const parsed = recurringDeleteSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const deleted = await RecurringRule.deleteOne({ _id: parsed.data.id, userId });
  if (deleted.deletedCount === 0) {
    return fail(NOT_FOUND);
  }
  revalidatePath("/recurring");
  return ok();
}

export async function confirmRecurringAction(input: unknown) {
  const parsed = recurringConfirmSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, date, amount, occurredDate } = parsed.data;
  const today = todayKey();
  const rule = await findRule(userId, id);
  if (!rule) {
    return fail(NOT_FOUND);
  }
  if (date > today) {
    return fail(NOT_DUE);
  }
  if (occurredDate && occurredDate > today) {
    return fail("Ngày ghi không được sau hôm nay");
  }
  const issue = await findRuleIssue(rule);
  if (issue) {
    return fail(issueMessage(issue));
  }

  const result = await recordOccurrence(rule, date, {
    amount,
    occurredAt: occurredDate ? occurredAtOf(occurredDate) : undefined,
  });
  if (result === "already-done") {
    return fail(ALREADY_DONE);
  }
  revalidateMoney();
  return ok();
}

export async function skipRecurringAction(input: unknown) {
  const parsed = recurringSkipSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const rule = await findRule(userId, parsed.data.id);
  if (!rule) {
    return fail(NOT_FOUND);
  }
  if (parsed.data.date > todayKey()) {
    return fail(NOT_DUE);
  }
  if ((await skipOccurrence(rule, parsed.data.date)) === "already-done") {
    return fail(ALREADY_DONE);
  }
  revalidatePath("/recurring");
  return ok();
}

/** Catch-up when the app is opened. */
export async function runRecurringAction() {
  const userId = await requireUserId();
  const summary = await runForUser(userId);
  if (summary.created > 0 || summary.paused > 0) {
    revalidateMoney();
  }
  await purgeDeletedQuietly({ userId, deadline: Date.now() + 5_000 });
  return ok(summary);
}
