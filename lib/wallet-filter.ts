import mongoose from "mongoose";

function walletObjectId(walletId: string | undefined) {
  return walletId && mongoose.isValidObjectId(walletId)
    ? new mongoose.Types.ObjectId(walletId)
    : null;
}

/** Aggregate $match for income/expense of the selected wallet ("" = all). */
export function walletMatch(walletId: string | undefined): {
  walletId?: mongoose.Types.ObjectId;
} {
  const id = walletObjectId(walletId);
  return id ? { walletId: id } : {};
}

/** Like walletMatch, plus transfers into and out of the wallet. */
export function walletInOutMatch(walletId: string | undefined): {
  $or?: Record<string, mongoose.Types.ObjectId>[];
} {
  const id = walletObjectId(walletId);
  return id
    ? { $or: [{ walletId: id }, { fromWalletId: id }, { toWalletId: id }] }
    : {};
}
