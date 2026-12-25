import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hydrateTransactions } from "@/lib/transaction-query";
import { Transaction } from "@/models/transaction";
import { seed, startDb, stopDb } from "./setup";

beforeAll(startDb);
afterAll(stopDb);

async function transactionInput(extra: Record<string, unknown> = {}) {
  const { userId, walletId, expenseId } = await seed();
  return {
    userId,
    type: "expense" as const,
    amount: 100_000,
    walletId,
    categoryId: expenseId,
    occurredAt: new Date(),
    ...extra,
  };
}

describe("transactions made by a recurring rule", () => {
  it("two transactions for the same occurrence are rejected", async () => {
    const input = await transactionInput({
      recurringId: new mongoose.Types.ObjectId(),
      recurringDate: "2026-12-01",
    });
    await Transaction.create(input);
    await expect(Transaction.create(input)).rejects.toMatchObject({ code: 11000 });
  });

  it("ordinary transactions are not affected by the unique index", async () => {
    const input = await transactionInput();
    await Transaction.create(input);
    const second = await Transaction.create(input);
    expect(second.recurringId).toBeNull();
  });

  it("old rows without the fields hydrate to null", async () => {
    const input = await transactionInput();
    const userId = new mongoose.Types.ObjectId(input.userId);
    await Transaction.collection.insertOne({ ...input, userId, walletId: null, categoryId: null });
    const rows = await Transaction.find({ userId }).lean();
    const [row] = await hydrateTransactions(
      input.userId,
      rows as unknown as Record<string, unknown>[],
    );
    expect(row.recurringId).toBeNull();
    expect(row.recurringDate).toBeNull();
  });
});
