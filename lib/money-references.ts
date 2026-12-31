import type mongoose from "mongoose";
import { Category } from "@/models/category";
import { Wallet } from "@/models/wallet";
import type { CategoryKind } from "@/types";

interface MoneyReferences {
  type: CategoryKind;
  walletId: unknown;
  categoryId: unknown;
}

/** A wallet of the user that can take new money: not archived, not savings. */
export async function isUsableWallet(
  userId: string,
  walletId: unknown,
  session: mongoose.ClientSession | null = null,
): Promise<boolean> {
  const wallet = await Wallet.exists({
    _id: walletId,
    userId,
    isArchived: false,
    type: { $ne: "savings" },
  }).session(session);
  return wallet !== null;
}

/** Which of the two cannot be used for a new income or expense, or null. */
export async function findInvalidReference(
  userId: string,
  input: MoneyReferences,
  session: mongoose.ClientSession | null = null,
): Promise<"wallet" | "category" | null> {
  // One after the other: a session does not support parallel reads.
  if (!(await isUsableWallet(userId, input.walletId, session))) {
    return "wallet";
  }
  const category = await Category.exists({
    _id: input.categoryId,
    userId,
    kind: input.type,
  }).session(session);
  return category ? null : "category";
}

/** The same check with the message shown when saving a form. */
export async function checkReferences(
  userId: string,
  input: MoneyReferences,
): Promise<string | null> {
  const invalid = await findInvalidReference(userId, input);
  if (!invalid) {
    return null;
  }
  return invalid === "wallet" ? "Ví không hợp lệ" : "Danh mục không hợp lệ";
}
