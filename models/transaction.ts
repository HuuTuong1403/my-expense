import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";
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
  receipts: { url: string; publicId: string }[];
  recurringId: mongoose.Types.ObjectId | null;
  recurringDate: string | null;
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
    receipts: {
      type: [
        new Schema(
          { url: { type: String, required: true }, publicId: { type: String, required: true } },
          { _id: false },
        ),
      ],
      default: [],
    },
    recurringId: { type: Schema.Types.ObjectId, ref: "RecurringRule", default: null },
    recurringDate: { type: String, default: null },
  },
  { timestamps: true },
);

TransactionSchema.index({ userId: 1, occurredAt: -1, _id: -1 });
TransactionSchema.index({ userId: 1, walletId: 1 });
TransactionSchema.index({ userId: 1, categoryId: 1 });
// Last line of defence against recording one recurring period twice.
TransactionSchema.index(
  { recurringId: 1, recurringDate: 1 },
  { unique: true, partialFilterExpression: { recurringId: { $type: "objectId" } } },
);
applyIdTransform(TransactionSchema);

export const Transaction =
  defineModel<ITransaction>("Transaction", TransactionSchema);
