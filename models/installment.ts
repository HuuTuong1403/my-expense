import mongoose, { Schema } from "mongoose";
import { MAX_MONTHS, MIN_MONTHS } from "@/lib/installment";
import { applyIdTransform, defineModel } from "@/lib/schema";
import type { InstallmentStatus } from "@/types";

export interface IInstallment {
  userId: mongoose.Types.ObjectId;
  name: string;
  /** Principal only, without fees. */
  totalAmount: number;
  months: number;
  monthlyFee: number;
  /** Due date of period 1, YYYY-MM-DD in Vietnam time. */
  startDate: string;
  /** The next period to pay is always paidCount + 1. */
  paidCount: number;
  walletId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  status: InstallmentStatus;
  /** Set only when paid off early. */
  settledDate: string | null;
}

const InstallmentSchema = new Schema<IInstallment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    totalAmount: { type: Number, required: true, min: 0 },
    months: { type: Number, required: true, min: MIN_MONTHS, max: MAX_MONTHS },
    monthlyFee: { type: Number, default: 0, min: 0 },
    startDate: { type: String, required: true },
    paidCount: { type: Number, default: 0, min: 0 },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    status: { type: String, enum: ["active", "completed"], default: "active" },
    settledDate: { type: String, default: null },
  },
  { timestamps: true },
);

InstallmentSchema.index({ userId: 1, status: 1 });
applyIdTransform(InstallmentSchema);

export const Installment = defineModel<IInstallment>("Installment", InstallmentSchema);
