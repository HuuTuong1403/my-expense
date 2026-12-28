"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { fail, ok, requireUserId } from "@/lib/session";
import { serializeDoc, serializeMany } from "@/lib/serialize";
import { Wallet } from "@/models/wallet";
import { Installment } from "@/models/installment";
import { RecurringRule } from "@/models/recurring-rule";
import { Transaction } from "@/models/transaction";
import {
  transferSchema,
  walletSchema,
  walletUpdateSchema,
} from "@/lib/validations/wallet";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import type { WalletClient } from "@/types";

export async function listWallets(
  includeArchived = false,
  options: { includeSavings?: boolean } = {},
) {
  const userId = await requireUserId();
  const filter: Record<string, unknown> = { userId };
  if (!includeArchived) {
    filter.isArchived = false;
  }
  if (!options.includeSavings) {
    filter.type = { $ne: "savings" };
  }
  const wallets = await Wallet.find(filter)
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean();
  return serializeMany<WalletClient>(wallets);
}

export async function getWalletTotals() {
  const all = await listWallets(false, { includeSavings: true });
  const totalAvailable = all
    .filter((wallet) => wallet.includeInTotal)
    .reduce((sum, wallet) => sum + wallet.currentBalance, 0);
  const creditDebt = all
    .filter((wallet) => wallet.type === "credit")
    .reduce((sum, wallet) => sum + Math.max(0, -wallet.currentBalance), 0);
  const wallets = all.filter((wallet) => wallet.type !== "savings");
  return { wallets, totalAvailable, creditDebt };
}

export async function createWalletAction(input: unknown) {
  const parsed = walletSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const count = await Wallet.countDocuments({ userId, isArchived: false });
  const includeInTotal =
    parsed.data.includeInTotal ?? parsed.data.type !== "credit";

  const wallet = await Wallet.create({
    userId,
    name: parsed.data.name,
    type: parsed.data.type,
    icon: parsed.data.icon,
    color: parsed.data.color,
    initialBalance: parsed.data.initialBalance,
    currentBalance: parsed.data.initialBalance,
    includeInTotal,
    sortOrder: count,
    isArchived: false,
  });

  revalidatePath("/");
  revalidatePath("/wallets");
  return ok(serializeDoc<WalletClient>(wallet));
}

export async function updateWalletAction(input: unknown) {
  const parsed = walletUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const wallet = await Wallet.findOne({ _id: parsed.data.id, userId });
  if (!wallet) {
    return fail("Không tìm thấy ví");
  }

  const balanceDiff = parsed.data.initialBalance - wallet.initialBalance;
  wallet.name = parsed.data.name;
  wallet.type = parsed.data.type;
  wallet.icon = parsed.data.icon;
  wallet.color = parsed.data.color;
  wallet.initialBalance = parsed.data.initialBalance;
  wallet.currentBalance += balanceDiff;
  wallet.includeInTotal =
    parsed.data.includeInTotal ?? parsed.data.type !== "credit";
  await wallet.save();

  revalidatePath("/");
  revalidatePath("/wallets");
  return ok(serializeDoc<WalletClient>(wallet));
}

export async function archiveWalletAction(id: string) {
  const userId = await requireUserId();
  const rules = await RecurringRule.countDocuments({ userId, walletId: id });
  if (rules > 0) {
    return fail(
      `Ví đang dùng cho ${rules} khoản định kỳ. Hãy đổi ví hoặc xóa các khoản đó trước.`,
    );
  }
  const plans = await Installment.countDocuments({ userId, walletId: id, status: "active" });
  if (plans > 0) {
    return fail(
      `Ví đang dùng cho ${plans} khoản trả góp. Hãy đổi ví hoặc xóa các khoản đó trước.`,
    );
  }
  const used = await Transaction.exists({
    userId,
    $or: [{ walletId: id }, { fromWalletId: id }, { toWalletId: id }],
  });
  if (used) {
    await Wallet.updateOne(
      { _id: id, userId },
      { isArchived: true, includeInTotal: false },
    );
  } else {
    await Wallet.deleteOne({ _id: id, userId });
  }
  revalidatePath("/");
  revalidatePath("/wallets");
  return ok();
}

export async function transferBetweenWalletsAction(input: unknown) {
  const parsed = transferSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }
  if (parsed.data.fromWalletId === parsed.data.toWalletId) {
    return fail("Hai ví phải khác nhau");
  }

  const userId = await requireUserId();
  const from = await Wallet.findOne({
    _id: parsed.data.fromWalletId,
    userId,
    isArchived: false,
  });
  const to = await Wallet.findOne({
    _id: parsed.data.toWalletId,
    userId,
    isArchived: false,
  });
  if (!from || !to) {
    return fail("Không tìm thấy ví");
  }

  await withMongoTransaction(async (session) => {
    await Transaction.create(
      [
        {
          userId: new mongoose.Types.ObjectId(userId),
          type: "transfer",
          amount: parsed.data.amount,
          walletId: null,
          fromWalletId: from._id,
          toWalletId: to._id,
          categoryId: null,
          occurredAt: new Date(parsed.data.occurredAt),
          note: parsed.data.note ?? "",
          receipts: [],
        },
      ],
      { session },
    );
    await applyBalanceDelta(
      session,
      userId,
      {
        type: "transfer",
        amount: parsed.data.amount,
        fromWalletId: String(from._id),
        toWalletId: String(to._id),
      },
      1,
    );
  });

  revalidatePath("/");
  revalidatePath("/wallets");
  revalidatePath("/transactions");
  return ok();
}
