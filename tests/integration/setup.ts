import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { inject } from "vitest";
import { connectDB } from "@/lib/mongodb";
import { Budget } from "@/models/budget";
import { Category } from "@/models/category";
import { Debt } from "@/models/debt";
import { DeletedTransaction } from "@/models/deleted-transaction";
import { ExpenseGroup } from "@/models/expense-group";
import { GroupExpense } from "@/models/group-expense";
import { Installment, type IInstallment } from "@/models/installment";
import type { InstallmentDoc } from "@/lib/installment-records";
import type { RuleDoc } from "@/lib/recurring-runner";
import { QuickTemplate } from "@/models/quick-template";
import { PushSubscription } from "@/models/push-subscription";
import { RecurringRule, type IRecurringRule } from "@/models/recurring-rule";
import { ReminderLog } from "@/models/reminder-log";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";

/** Connects to a fresh database on the temporary server, never the one in .env.local. */
export async function startDb(): Promise<void> {
  const uri = new URL(inject("mongoUri"));
  uri.pathname = `/test-${randomUUID()}`;
  process.env.MONGODB_URI = uri.toString();
  await connectDB();
  for (const model of [Wallet, Category, Transaction, RecurringRule, DeletedTransaction, QuickTemplate, Budget, Installment, PushSubscription, ReminderLog, Debt, ExpenseGroup, GroupExpense]) {
    await model.createCollection();
    await model.syncIndexes();
  }
}

export async function stopDb(): Promise<void> {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

export async function seed() {
  const userId = new mongoose.Types.ObjectId();
  const wallet = await Wallet.create({
    userId,
    name: "Tiền mặt",
    type: "cash",
    initialBalance: 10_000_000,
    currentBalance: 10_000_000,
  });
  const [expense, income] = await Category.create([
    { userId, name: "Nhà ở", kind: "expense" },
    { userId, name: "Lương", kind: "income" },
  ]);
  return {
    userId: String(userId),
    walletId: String(wallet._id),
    expenseId: String(expense._id),
    incomeId: String(income._id),
  };
}

/** An expense of 100.000 every month from 2026-10-01, recorded automatically. */
export async function createRule(
  owner: { userId: string; walletId: string; expenseId: string },
  extra: Partial<Record<keyof IRecurringRule, unknown>> = {},
): Promise<RuleDoc> {
  const rule = await RecurringRule.create({
    userId: owner.userId,
    name: "Tiền nhà",
    type: "expense",
    amount: 100_000,
    walletId: owner.walletId,
    categoryId: owner.expenseId,
    frequency: "month",
    startDate: "2026-10-01",
    nextDate: "2026-10-01",
    mode: "auto",
    ...extra,
  } as unknown as IRecurringRule);
  return reloadRule(rule._id);
}

export async function reloadRule(id: unknown): Promise<RuleDoc> {
  return (await RecurringRule.findById(id).lean()) as unknown as RuleDoc;
}

/** 12.000.000 over 12 months from 2026-09-15, three periods already paid. */
export async function createInstallment(
  owner: { userId: string; walletId: string; expenseId: string },
  extra: Partial<Record<keyof IInstallment, unknown>> = {},
): Promise<InstallmentDoc> {
  const doc = await Installment.create({
    userId: owner.userId,
    name: "iPhone 17",
    totalAmount: 12_000_000,
    months: 12,
    monthlyFee: 0,
    startDate: "2026-09-15",
    paidCount: 3,
    walletId: owner.walletId,
    categoryId: owner.expenseId,
    ...extra,
  } as unknown as IInstallment);
  return (await Installment.findById(doc._id).lean()) as unknown as InstallmentDoc;
}

export async function balanceOf(walletId: string): Promise<number | undefined> {
  return (await Wallet.findById(walletId).lean())?.currentBalance;
}
