import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { inject } from "vitest";
import { connectDB } from "@/lib/mongodb";
import { Category } from "@/models/category";
import { RecurringRule } from "@/models/recurring-rule";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";

/** Connects to a fresh database on the temporary server, never the one in .env.local. */
export async function startDb(): Promise<void> {
  const uri = new URL(inject("mongoUri"));
  uri.pathname = `/test-${randomUUID()}`;
  process.env.MONGODB_URI = uri.toString();
  await connectDB();
  for (const model of [Wallet, Category, Transaction, RecurringRule]) {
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
