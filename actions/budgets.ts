"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { planBudgetCopy, type BudgetCopyPlan } from "@/lib/budget-copy";
import type { YearMonth } from "@/lib/budget-plan";
import { isDuplicateKeyError } from "@/lib/mongo-errors";
import { fail, ok, requireUserId } from "@/lib/session";
import { serializeDoc } from "@/lib/serialize";
import { Budget } from "@/models/budget";
import { Category } from "@/models/category";
import { Transaction } from "@/models/transaction";
import {
  budgetMonthSchema,
  budgetUpsertSchema,
} from "@/lib/validations/budget";
import { currentYearMonth, getMonthRange } from "@/lib/date-range";
import type { BudgetClient } from "@/types";

/** Budgets that "Dùng lại" can add to a month, from at most a year back. */
async function findBudgetCopy(
  userId: string,
  target: YearMonth,
  categoryIds: string[],
): Promise<BudgetCopyPlan | null> {
  const rows = await Budget.find({
    userId,
    $or: [
      { year: target.year, month: { $lte: target.month } },
      { year: target.year - 1, month: { $gte: target.month } },
    ],
  }).lean();
  return planBudgetCopy({
    target,
    current: currentYearMonth(),
    rows: rows.map((row) => ({
      year: row.year,
      month: row.month,
      categoryId: String(row.categoryId),
      amount: row.amount,
    })),
    categoryIds,
  });
}

export async function listBudgetsAction(input?: unknown) {
  const defaults = currentYearMonth();
  const parsed = budgetMonthSchema.safeParse(input ?? defaults);
  if (!parsed.success) {
    return fail("Tháng không hợp lệ");
  }

  const userId = await requireUserId();
  const { year, month } = parsed.data;
  const { from, to } = getMonthRange(year, month);

  const [categories, budgets, spent] = await Promise.all([
    Category.find({ userId, kind: "expense", parentId: null })
      .sort({ sortOrder: 1 })
      .lean(),
    Budget.find({ userId, year, month }).lean(),
    Transaction.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          type: "expense",
          occurredAt: { $gte: from, $lte: to },
        },
      },
      { $group: { _id: "$categoryId", total: { $sum: "$amount" } } },
    ]),
  ]);

  const children = await Category.find({
    userId,
    kind: "expense",
    parentId: { $ne: null },
  }).lean();
  const parentByChild = new Map(
    children.map((item) => [String(item._id), String(item.parentId)]),
  );
  const spentByCategory = new Map<string, number>();
  for (const row of spent) {
    const id = row._id ? String(row._id) : "";
    const parentId = parentByChild.get(id) ?? id;
    spentByCategory.set(
      parentId,
      (spentByCategory.get(parentId) ?? 0) + row.total,
    );
  }

  const budgetMap = new Map(
    budgets.map((item) => [String(item.categoryId), item]),
  );

  const items: BudgetClient[] = categories.map((category) => {
    const budget = budgetMap.get(String(category._id));
    return {
      id: budget ? String(budget._id) : `${category._id}-${year}-${month}`,
      userId,
      categoryId: String(category._id),
      year,
      month,
      amount: budget?.amount ?? 0,
      spent: spentByCategory.get(String(category._id)) ?? 0,
      categoryName: category.name,
      categoryIcon: category.icon,
      categoryColor: category.color,
    };
  });

  const copy = await findBudgetCopy(
    userId,
    { year, month },
    items.map((item) => item.categoryId),
  );
  const copySource = copy ? { ...copy.source, count: copy.items.length } : null;

  return ok({ year, month, items, copySource });
}

/** Sets the budgets of the last planned month for the categories still without one. */
export async function copyBudgetsAction(input: unknown) {
  const parsed = budgetMonthSchema.safeParse(input);
  if (!parsed.success) {
    return fail("Tháng không hợp lệ");
  }
  const userId = await requireUserId();
  const { year, month } = parsed.data;
  const categories = await Category.find({ userId, kind: "expense", parentId: null })
    .select("_id")
    .lean();
  const plan = await findBudgetCopy(
    userId,
    { year, month },
    categories.map((item) => String(item._id)),
  );
  const copied = plan ? await fillBudgets(userId, { year, month }, plan.items) : 0;
  if (copied === 0) {
    return fail("Không còn ngân sách nào để dùng lại");
  }

  revalidatePath("/budgets");
  revalidatePath("/");
  return ok({ copied });
}

/** Never replaces an amount above 0, not even one saved a moment ago. */
async function fillBudgets(
  userId: string,
  { year, month }: YearMonth,
  items: BudgetCopyPlan["items"],
): Promise<number> {
  try {
    const result = await Budget.bulkWrite(
      items.map(({ categoryId, amount }) => ({
        updateOne: {
          filter: {
            userId: new mongoose.Types.ObjectId(userId),
            categoryId: new mongoose.Types.ObjectId(categoryId),
            year,
            month,
            amount: { $not: { $gt: 0 } },
          },
          update: { $set: { amount } },
          upsert: true,
        },
      })),
      { ordered: false },
    );
    return result.upsertedCount + result.modifiedCount;
  } catch (error) {
    // Someone set that budget meanwhile: the filter no longer matches, so the
    // upsert hits the unique index. The other categories are still written.
    if (
      error instanceof mongoose.mongo.MongoBulkWriteError &&
      [error.writeErrors].flat().every(isDuplicateKeyError)
    ) {
      return error.upsertedCount + error.modifiedCount;
    }
    throw error;
  }
}

export async function upsertBudgetAction(input: unknown) {
  const parsed = budgetUpsertSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const budget = await Budget.findOneAndUpdate(
    {
      userId,
      categoryId: parsed.data.categoryId,
      year: parsed.data.year,
      month: parsed.data.month,
    },
    {
      $set: { amount: parsed.data.amount },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  revalidatePath("/budgets");
  revalidatePath("/");
  return ok(serializeDoc(budget));
}
