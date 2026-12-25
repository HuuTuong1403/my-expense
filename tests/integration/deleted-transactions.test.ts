import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runRecurringAction } from "@/actions/recurring";
import { deleteTransactionsAction, restoreTransactionsAction } from "@/actions/transactions";
import { destroyReceipt } from "@/lib/cloudinary";
import {
  deleteTransactions,
  purgeDeletedTransactions,
  restoreTransactions,
} from "@/lib/deleted-transactions";
import { Category } from "@/models/category";
import { DeletedTransaction, type TransactionSnapshot } from "@/models/deleted-transaction";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import { balanceOf, seed, startDb, stopDb } from "./setup";

const signedIn = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: signedIn.userId } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/cloudinary", async (original) => ({
  ...(await original<typeof import("@/lib/cloudinary")>()),
  destroyReceipt: vi.fn(),
}));

const START = 10_000_000;
const HOUR = 60 * 60 * 1000;
const id = () => new mongoose.Types.ObjectId();
let owner: Awaited<ReturnType<typeof seed>>;

/** Inserts a transaction and applies it to its wallet; transfers only insert. */
async function add(amount: number, extra: Record<string, unknown> = {}) {
  const doc = (await Transaction.create({
    userId: owner.userId,
    type: "expense",
    amount,
    walletId: owner.walletId,
    categoryId: owner.expenseId,
    occurredAt: new Date("2026-12-20T05:00:00Z"),
    ...extra,
  } as never)) as unknown as TransactionSnapshot;
  if (doc.type !== "transfer") {
    await Wallet.updateOne(
      { _id: doc.walletId },
      { $inc: { currentBalance: doc.type === "income" ? amount : -amount } },
    );
  }
  return String(doc._id);
}

const receipt = (publicId: string) => ({ url: `https://img/${publicId}`, publicId });
const age = (batchId: string, hours: number) =>
  DeletedTransaction.updateMany(
    { batchId },
    { deletedAt: new Date(Date.now() - hours * HOUR) },
  );

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
  signedIn.userId = owner.userId;
  await DeletedTransaction.deleteMany({});
  vi.mocked(destroyReceipt).mockReset();
});

describe("delete and restore", () => {
  it("restores every field", async () => {
    const txId = await add(65_000, {
      note: "Ăn trưa",
      receipts: [receipt("a")],
      recurringId: id(),
      recurringDate: "2026-12-20",
    });
    const before = await Transaction.findById(txId).lean();
    const { deleted, batchId } = await deleteTransactions(owner.userId, [txId]);
    expect(deleted).toBe(1);
    expect(await Transaction.findById(txId).lean()).toBeNull();
    expect(await restoreTransactions(owner.userId, batchId)).toEqual({ restored: 1 });
    expect(await Transaction.findById(txId).lean()).toEqual(before);
    expect(await DeletedTransaction.countDocuments()).toBe(0);
  });

  it("keeps balances right for income, expense and transfer", async () => {
    const other = (await Wallet.create({
      userId: owner.userId,
      name: "Ngân hàng",
      type: "bank",
      initialBalance: 0,
      currentBalance: 300_000,
    } as never)) as unknown as { _id: mongoose.Types.ObjectId };
    await Wallet.updateOne({ _id: owner.walletId }, { $inc: { currentBalance: -300_000 } });
    const ids = [
      await add(50_000),
      await add(200_000, { type: "income", categoryId: owner.incomeId }),
      await add(300_000, {
        type: "transfer",
        walletId: null,
        categoryId: null,
        fromWalletId: owner.walletId,
        toWalletId: other._id,
      }),
    ];
    const before = START - 300_000 - 50_000 + 200_000;
    expect(await balanceOf(owner.walletId)).toBe(before);
    const { batchId } = await deleteTransactions(owner.userId, ids);
    expect(await balanceOf(owner.walletId)).toBe(START);
    expect(await balanceOf(String(other._id))).toBe(0);
    expect(await restoreTransactions(owner.userId, batchId)).toEqual({ restored: 3 });
    expect(await balanceOf(owner.walletId)).toBe(before);
    expect(await balanceOf(String(other._id))).toBe(300_000);
  });

  it("refunds once when two deletes overlap", async () => {
    const txId = await add(50_000);
    const results = await Promise.all([
      deleteTransactions(owner.userId, [txId]),
      deleteTransactions(owner.userId, [txId]),
    ]);
    expect(results.reduce((sum, item) => sum + item.deleted, 0)).toBe(1);
    expect(await balanceOf(owner.walletId)).toBe(START);
    expect(await DeletedTransaction.countDocuments()).toBe(1);
  });

  it("restores once when pressed twice", async () => {
    const { batchId } = await deleteTransactions(owner.userId, [await add(50_000)]);
    const results = await Promise.all([
      restoreTransactions(owner.userId, batchId),
      restoreTransactions(owner.userId, batchId),
    ]);
    expect(results).toContainEqual({ restored: 1 });
    expect(results).toContainEqual({ error: "gone" });
    expect(await balanceOf(owner.walletId)).toBe(START - 50_000);
  });

  it("ignores another user's rows", async () => {
    const txId = await add(50_000);
    const stranger = String(id());
    expect((await deleteTransactions(stranger, [txId])).deleted).toBe(0);
    const { batchId } = await deleteTransactions(owner.userId, [txId]);
    expect(await restoreTransactions(stranger, batchId)).toEqual({ error: "gone" });
    expect(await DeletedTransaction.countDocuments()).toBe(1);
  });

  it.each(["wallet", "category"])("refuses when the %s is gone", async (what) => {
    const { batchId } = await deleteTransactions(owner.userId, [
      await add(50_000),
      await add(20_000),
    ]);
    if (what === "wallet") {
      await Wallet.deleteOne({ _id: owner.walletId });
    } else {
      await Category.deleteOne({ _id: owner.expenseId });
    }
    expect(await restoreTransactions(owner.userId, batchId)).toEqual({ error: "reference" });
    expect(await Transaction.countDocuments({ userId: owner.userId })).toBe(0);
    expect(await DeletedTransaction.countDocuments()).toBe(2);
  });

  it("restores into an archived wallet", async () => {
    const { batchId } = await deleteTransactions(owner.userId, [await add(50_000)]);
    await Wallet.updateOne({ _id: owner.walletId }, { isArchived: true });
    expect(await restoreTransactions(owner.userId, batchId)).toEqual({ restored: 1 });
    expect(await balanceOf(owner.walletId)).toBe(START - 50_000);
  });

  it("refuses a recurring period recorded again", async () => {
    const period = { recurringId: id(), recurringDate: "2026-12-20" };
    const { batchId } = await deleteTransactions(owner.userId, [await add(50_000, period)]);
    await add(70_000, period);
    expect(await restoreTransactions(owner.userId, batchId)).toEqual({ error: "duplicate" });
    expect(await balanceOf(owner.walletId)).toBe(START - 70_000);
    expect(await DeletedTransaction.countDocuments()).toBe(1);
  });

  it("keeps receipts when deleting", async () => {
    await deleteTransactions(owner.userId, [await add(1000, { receipts: [receipt("a")] })]);
    expect(destroyReceipt).not.toHaveBeenCalled();
  });
});

describe("purgeDeletedTransactions", () => {
  it("purges only expired rows", async () => {
    const old = await deleteTransactions(owner.userId, [
      await add(1000, { receipts: [receipt("old")] }),
    ]);
    const recent = await deleteTransactions(owner.userId, [
      await add(1000, { receipts: [receipt("recent")] }),
    ]);
    await age(old.batchId, 25);
    await age(recent.batchId, 23);
    expect(await purgeDeletedTransactions({ now: new Date() })).toBe(1);
    expect(vi.mocked(destroyReceipt).mock.calls).toEqual([["old"]]);
    expect(await restoreTransactions(owner.userId, old.batchId)).toEqual({ error: "gone" });
    expect(await restoreTransactions(owner.userId, recent.batchId)).toEqual({ restored: 1 });
  });

  it("keeps an image used by a live or a restorable transaction", async () => {
    await add(2000, { receipts: [receipt("live")] });
    const first = await deleteTransactions(owner.userId, [
      await add(1000, { receipts: [receipt("live")] }),
    ]);
    await deleteTransactions(owner.userId, [await add(1000, { receipts: [receipt("kept")] })]);
    const second = await deleteTransactions(owner.userId, [
      await add(1000, { receipts: [receipt("kept")] }),
    ]);
    await age(first.batchId, 25);
    await age(second.batchId, 25);
    expect(await purgeDeletedTransactions({ now: new Date() })).toBe(2);
    expect(destroyReceipt).not.toHaveBeenCalled();
  });

  it("purges one user when asked", async () => {
    const { batchId } = await deleteTransactions(owner.userId, [await add(1000)]);
    await age(batchId, 25);
    expect(await purgeDeletedTransactions({ userId: String(id()), now: new Date() })).toBe(0);
    expect(await DeletedTransaction.countDocuments()).toBe(1);
    expect(await purgeDeletedTransactions({ userId: owner.userId, now: new Date() })).toBe(1);
  });

  it("stops at the deadline", async () => {
    const { batchId } = await deleteTransactions(owner.userId, [await add(1000)]);
    await age(batchId, 25);
    const deadline = Date.now() - 1;
    expect(await purgeDeletedTransactions({ now: new Date(), deadline })).toBe(0);
  });

  it("runs when the app opens, and a failure there stays quiet", async () => {
    const { batchId } = await deleteTransactions(owner.userId, [await add(1000)]);
    await age(batchId, 25);
    expect((await runRecurringAction()).success).toBe(true);
    expect(await DeletedTransaction.countDocuments()).toBe(0);

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = vi.spyOn(DeletedTransaction, "findOneAndDelete").mockImplementation(() => {
      throw new Error("down");
    });
    expect((await runRecurringAction()).success).toBe(true);
    expect(log).toHaveBeenCalled();
    broken.mockRestore();
    log.mockRestore();
  });
});

describe("actions", () => {
  it("deletes and restores", async () => {
    const result = await deleteTransactionsAction({ ids: [await add(50_000)] });
    if (!result.success) {
      throw new Error(result.error);
    }
    const { deleted, batchId } = result.data;
    expect(deleted).toBe(1);
    expect(await restoreTransactionsAction({ batchId })).toEqual({
      success: true,
      data: { restored: 1 },
    });
    expect(await restoreTransactionsAction({ batchId })).toEqual({
      success: false,
      error: "Không còn hoàn tác được",
    });
  });

  it("rejects malformed input", async () => {
    expect((await deleteTransactionsAction({ ids: ["x"] })).success).toBe(false);
    expect((await restoreTransactionsAction({ batchId: { $ne: null } })).success).toBe(false);
  });
});
