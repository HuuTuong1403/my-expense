"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { fail, ok, requireUserId } from "@/lib/session";
import { serializeDoc } from "@/lib/serialize";
import { Budget } from "@/models/budget";
import { Category } from "@/models/category";
import { Transaction } from "@/models/transaction";
import {
  budgetMonthSchema,
  budgetUpsertSchema,
} from "@/lib/validations/budget";
import { currentYearMonth } from "@/lib/date-range";
import type { BudgetClient } from "@/types";

export async function listBudgetsAction(input?: unknown) {
  const defaults = currentYearMonth();
  const parsed = budgetMonthSchema.safeParse(input ?? defaults);
  if (!parsed.success) {
    return fail("Tháng không hợp lệ");
  }

  const userId = await requireUserId();
  const { year, month } = parsed.data;
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59, 999);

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
          occurredAt: { $gte: start, $lte: end },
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

  return ok({ year, month, items });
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
