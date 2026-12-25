import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import { destroyReceipt } from "@/lib/cloudinary";
import { isDuplicateKeyError } from "@/lib/mongo-errors";
import { Category } from "@/models/category";
import { DeletedTransaction, type TransactionSnapshot } from "@/models/deleted-transaction";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";

/** How long a deleted transaction and its images are kept. */
export const KEEP_DELETED_MS = 24 * 60 * 60 * 1000;

export type RestoreResult = { restored: number } | { error: "gone" | "reference" | "duplicate" };

function balancePayload(tx: TransactionSnapshot) {
  return {
    type: tx.type,
    amount: tx.amount,
    walletId: tx.walletId ? String(tx.walletId) : null,
    fromWalletId: tx.fromWalletId ? String(tx.fromWalletId) : null,
    toWalletId: tx.toWalletId ? String(tx.toWalletId) : null,
  };
}

/**
 * Removes transactions, gives the money back to the wallets and keeps a copy
 * for `restoreTransactions`. Reads inside the transaction: of two overlapping
 * deletes, the later one finds nothing left to refund.
 */
export async function deleteTransactions(
  userId: string,
  ids: string[],
): Promise<{ deleted: number; batchId: string }> {
  const batchId = randomUUID();
  const deleted = await withMongoTransaction(async (session) => {
    const rows = (await Transaction.find({ _id: { $in: ids }, userId })
      .session(session)
      .lean()) as unknown as TransactionSnapshot[];
    if (rows.length === 0) {
      return 0;
    }
    const deletedAt = new Date();
    await Transaction.deleteMany({ _id: { $in: rows.map((row) => row._id) }, userId }, { session });
    await DeletedTransaction.insertMany(
      rows.map((data) => ({ userId: data.userId, batchId, deletedAt, data })),
      { session },
    );
    for (const row of rows) {
      await applyBalanceDelta(session, userId, balancePayload(row), -1);
    }
    return rows.length;
  });
  return { deleted, batchId };
}

/** Puts one delete back, all or nothing. */
export async function restoreTransactions(
  userId: string,
  batchId: string,
): Promise<RestoreResult> {
  try {
    return await withMongoTransaction<RestoreResult>(async (session) => {
      const copies = await DeletedTransaction.find({ userId, batchId }).session(session).lean();
      if (copies.length === 0) {
        return { error: "gone" };
      }
      const rows = copies.map((copy) => copy.data);
      if (!(await referencesExist(userId, rows, session))) {
        return { error: "reference" };
      }
      await DeletedTransaction.deleteMany(
        { _id: { $in: copies.map((copy) => copy._id) } },
        { session },
      );
      // The raw driver keeps the document exactly as it was, timestamps included.
      await Transaction.collection.insertMany(rows as never[], { session });
      for (const row of rows) {
        await applyBalanceDelta(session, userId, balancePayload(row), 1);
      }
      return { restored: rows.length };
    });
  } catch (error) {
    // The recurring period was recorded again in the meantime.
    if (isDuplicateKeyError(error)) {
      return { error: "duplicate" };
    }
    throw error;
  }
}

/** Archived wallets count: deleting refunded them too. */
async function referencesExist(
  userId: string,
  rows: TransactionSnapshot[],
  session: mongoose.ClientSession,
): Promise<boolean> {
  const unique = (ids: (mongoose.Types.ObjectId | null | undefined)[]) => [
    ...new Set(ids.filter(Boolean).map(String)),
  ];
  const walletIds = unique(rows.flatMap((row) => [row.walletId, row.fromWalletId, row.toWalletId]));
  const categoryIds = unique(rows.map((row) => row.categoryId));
  const wallets = await Wallet.countDocuments({ _id: { $in: walletIds }, userId }).session(session);
  const categories = await Category.countDocuments({ _id: { $in: categoryIds }, userId }).session(
    session,
  );
  return wallets === walletIds.length && categories === categoryIds.length;
}

/** Drops copies older than a day with their images. Returns how many were dropped. */
export async function purgeDeletedTransactions({
  userId,
  now,
  deadline = Infinity,
}: {
  userId?: string;
  now: Date;
  deadline?: number;
}): Promise<number> {
  const expired = {
    ...(userId ? { userId } : {}),
    deletedAt: { $lt: new Date(now.getTime() - KEEP_DELETED_MS) },
  };
  let purged = 0;
  while (Date.now() < deadline) {
    // The copy goes first: a transaction can then never come back without its
    // images. A crash in between only leaves an unused file behind.
    const copy = await DeletedTransaction.findOneAndDelete(expired).lean();
    if (!copy) {
      break;
    }
    purged += 1;
    for (const { publicId } of copy.data.receipts ?? []) {
      const inUse =
        (await Transaction.exists({ userId: copy.userId, "receipts.publicId": publicId })) ??
        (await DeletedTransaction.exists({
          userId: copy.userId,
          "data.receipts.publicId": publicId,
        }));
      if (!inUse) {
        await destroyReceipt(publicId);
      }
    }
  }
  return purged;
}

/** For places where cleaning up must never get in the way of the real work. */
export async function purgeDeletedQuietly(
  options: Omit<Parameters<typeof purgeDeletedTransactions>[0], "now">,
): Promise<void> {
  try {
    await purgeDeletedTransactions({ ...options, now: new Date() });
  } catch (error) {
    console.error("[deleted-transactions]", error);
  }
}
