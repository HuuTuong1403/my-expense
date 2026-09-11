import mongoose from "mongoose";
import { Wallet } from "@/models/wallet";
import type { TransactionType } from "@/types";

interface BalancePayload {
  type: TransactionType;
  amount: number;
  walletId?: string | null;
  fromWalletId?: string | null;
  toWalletId?: string | null;
}

export async function applyBalanceDelta(
  session: mongoose.ClientSession,
  userId: string,
  payload: BalancePayload,
  sign: 1 | -1
): Promise<void> {
  const delta = payload.amount * sign;
  const uid = new mongoose.Types.ObjectId(userId);

  if (payload.type === "income" && payload.walletId) {
    await Wallet.updateOne(
      { _id: payload.walletId, userId: uid },
      { $inc: { currentBalance: delta } },
      { session }
    );
    return;
  }

  if (payload.type === "expense" && payload.walletId) {
    await Wallet.updateOne(
      { _id: payload.walletId, userId: uid },
      { $inc: { currentBalance: -delta } },
      { session }
    );
    return;
  }

  if (payload.type === "transfer" && payload.fromWalletId && payload.toWalletId) {
    await Wallet.updateOne(
      { _id: payload.fromWalletId, userId: uid },
      { $inc: { currentBalance: -delta } },
      { session }
    );
    await Wallet.updateOne(
      { _id: payload.toWalletId, userId: uid },
      { $inc: { currentBalance: delta } },
      { session }
    );
  }
}

export async function withMongoTransaction<T>(
  work: (session: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result as T;
  } finally {
    await session.endSession();
  }
}
