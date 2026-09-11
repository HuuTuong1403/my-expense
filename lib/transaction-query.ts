import mongoose from "mongoose";
import { Category } from "@/models/category";
import { Wallet } from "@/models/wallet";
import { serializeDoc } from "@/lib/serialize";
import { getPeriodRange } from "@/lib/date-range";
import type { PeriodFilter, TransactionClient } from "@/types";

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function buildListFilter(
  userId: string,
  input: {
    period: PeriodFilter;
    from?: string;
    to?: string;
    keyword?: string;
    walletId?: string;
    categoryId?: string;
  },
) {
  const filter: Record<string, unknown> = { userId };
  const range = getPeriodRange(input.period, input.from, input.to);
  if (range.from || range.to) {
    filter.occurredAt = {
      ...(range.from ? { $gte: range.from } : {}),
      ...(range.to ? { $lte: range.to } : {}),
    };
  }
  if (input.keyword?.trim()) {
    filter.note = { $regex: escapeRegex(input.keyword.trim()), $options: "i" };
  }
  if (input.walletId) {
    filter.$or = [
      { walletId: input.walletId },
      { fromWalletId: input.walletId },
      { toWalletId: input.walletId },
    ];
  }
  if (input.categoryId) {
    const children = await Category.find({
      userId,
      parentId: input.categoryId,
    }).select("_id");
    const ids = [input.categoryId, ...children.map((item) => item._id)];
    filter.categoryId = { $in: ids };
  }
  return filter;
}

export async function hydrateTransactions(
  userId: string,
  rows: Record<string, unknown>[],
): Promise<TransactionClient[]> {
  const [wallets, categories] = await Promise.all([
    Wallet.find({ userId }).lean(),
    Category.find({ userId }).lean(),
  ]);
  const walletMap = new Map(wallets.map((item) => [String(item._id), item]));
  const categoryMap = new Map(
    categories.map((item) => [String(item._id), item]),
  );

  return rows.map((row) => {
    const tx = serializeDoc<TransactionClient>(row);
    const wallet = tx.walletId ? walletMap.get(tx.walletId) : undefined;
    const from = tx.fromWalletId ? walletMap.get(tx.fromWalletId) : undefined;
    const to = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
    const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
    return {
      ...tx,
      walletName: wallet?.name,
      fromWalletName: from?.name,
      toWalletName: to?.name,
      categoryName: category?.name,
      categoryIcon: category?.icon,
      categoryColor: category?.color,
    };
  });
}

export function parseCursor(cursor?: string) {
  if (!cursor) {
    return null;
  }
  const [occurredAt, id] = cursor.split("|");
  return {
    occurredAt: new Date(occurredAt),
    id: new mongoose.Types.ObjectId(id),
  };
}
