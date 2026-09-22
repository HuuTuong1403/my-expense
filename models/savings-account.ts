import mongoose, { Schema, models, model } from "mongoose";
import { applyIdTransform } from "@/lib/schema";
import type { SavingsAccountStatus } from "@/types";

export interface ISavingsAccount {
  userId: mongoose.Types.ObjectId;
  walletId: mongoose.Types.ObjectId;
  name: string;
  bankName: string;
  interestRate: number;
  termMonths: number;
  startDate: Date;
  maturityDate: Date;
  status: SavingsAccountStatus;
  note: string;
}

const SavingsAccountSchema = new Schema<ISavingsAccount>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    walletId: {
      type: Schema.Types.ObjectId,
      ref: "Wallet",
      required: true,
      unique: true,
    },
    name: { type: String, required: true, trim: true },
    bankName: { type: String, required: true, default: "", trim: true },
    interestRate: { type: Number, required: true, min: 0 },
    termMonths: { type: Number, required: true, min: 1 },
    startDate: { type: Date, required: true },
    maturityDate: { type: Date, required: true },
    status: {
      type: String,
      required: true,
      enum: ["active", "closed"],
      default: "active",
    },
    note: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

SavingsAccountSchema.index({ userId: 1, status: 1 });
applyIdTransform(SavingsAccountSchema);

export const SavingsAccount =
  (models.SavingsAccount as mongoose.Model<ISavingsAccount>) ||
  model<ISavingsAccount>("SavingsAccount", SavingsAccountSchema);
