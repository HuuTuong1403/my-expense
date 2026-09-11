import mongoose, { Schema, models, model } from "mongoose";
import { applyIdTransform } from "@/lib/schema";
import type { WalletType } from "@/types";

export interface IWallet {
  userId: mongoose.Types.ObjectId;
  name: string;
  type: WalletType;
  icon: string;
  color: string;
  initialBalance: number;
  currentBalance: number;
  includeInTotal: boolean;
  sortOrder: number;
  isArchived: boolean;
}

const WalletSchema = new Schema<IWallet>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    type: { type: String, required: true },
    icon: { type: String, required: true, default: "MdAccountBalanceWallet" },
    color: { type: String, required: true, default: "#0ea5e9" },
    initialBalance: { type: Number, required: true, default: 0 },
    currentBalance: { type: Number, required: true, default: 0 },
    includeInTotal: { type: Boolean, required: true, default: true },
    sortOrder: { type: Number, required: true, default: 0 },
    isArchived: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);

WalletSchema.index({ userId: 1, sortOrder: 1 });
applyIdTransform(WalletSchema);

export const Wallet =
  (models.Wallet as mongoose.Model<IWallet>) ||
  model<IWallet>("Wallet", WalletSchema);
