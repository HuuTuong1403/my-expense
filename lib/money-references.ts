import type mongoose from "mongoose";
import { Category } from "@/models/category";
import { Wallet } from "@/models/wallet";
import type { CategoryKind } from "@/types";

interface MoneyReferences {
  type: CategoryKind;
  walletId: unknown;
  categoryId: unknown;
}

/** Which of the two cannot be used for a new income or expense, or null. */
export async function findInvalidReference(
  userId: string,
  input: MoneyReferences,
  session: mongoose.ClientSession | null = null,
): Promise<"wallet" | "category" | null> {
  // One after the other: a session does not support parallel reads.
  const wallet = await Wallet.exists({
    _id: input.walletId,
    userId,
    isArchived: false,
    type: { $ne: "savings" },
  }).session(session);
  if (!wallet) {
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
