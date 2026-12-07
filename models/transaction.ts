import mongoose, { Schema, models, model } from "mongoose";
import { applyIdTransform } from "@/lib/schema";
import type { TransactionType } from "@/types";

export interface ITransaction {
  userId: mongoose.Types.ObjectId;
  type: TransactionType;
  amount: number;
  walletId: mongoose.Types.ObjectId | null;
  fromWalletId: mongoose.Types.ObjectId | null;
  toWalletId: mongoose.Types.ObjectId | null;
  categoryId: mongoose.Types.ObjectId | null;
  occurredAt: Date;
  note: string;
  receiptUrl: string | null;
  receiptPublicId: string | null;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet", default: null },
    fromWalletId: { type: Schema.Types.ObjectId, ref: "Wallet", default: null },
    toWalletId: { type: Schema.Types.ObjectId, ref: "Wallet", default: null },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", default: null },
    occurredAt: { type: Date, required: true },
    note: { type: String, default: "" },
    receiptUrl: { type: String, default: null },
    receiptPublicId: { type: String, default: null },
  },
  { timestamps: true },
);

TransactionSchema.index({ userId: 1, occurredAt: -1, _id: -1 });
TransactionSchema.index({ userId: 1, walletId: 1 });
TransactionSchema.index({ userId: 1, categoryId: 1 });
applyIdTransform(TransactionSchema);

export const Transaction =
  (models.Transaction as mongoose.Model<ITransaction>) ||
  model<ITransaction>("Transaction", TransactionSchema);
