import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";
import type { DebtDirection, DebtStatus } from "@/types";

export interface IDebtPayment {
  _id: mongoose.Types.ObjectId;
  amount: number;
  /** YYYY-MM-DD in Vietnam time. */
  date: string;
  /** null: no wallet, so no transaction. */
  walletId: mongoose.Types.ObjectId | null;
}

export interface IDebt {
  userId: mongoose.Types.ObjectId;
  direction: DebtDirection;
  person: string;
  amount: number;
  /** YYYY-MM-DD in Vietnam time, as is dueDate. */
  date: string;
  dueDate: string | null;
  walletId: mongoose.Types.ObjectId | null;
  note: string;
  payments: IDebtPayment[];
  /** Always the sum of payments. */
  paidAmount: number;
  status: DebtStatus;
}

const PaymentSchema = new Schema<IDebtPayment>({
  amount: { type: Number, required: true, min: 1 },
  date: { type: String, required: true },
  walletId: { type: Schema.Types.ObjectId, ref: "Wallet", default: null },
});

const DebtSchema = new Schema<IDebt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    direction: { type: String, enum: ["lend", "borrow"], required: true },
    person: { type: String, required: true, trim: true, maxlength: 60 },
    amount: { type: Number, required: true, min: 1 },
    date: { type: String, required: true },
    dueDate: { type: String, default: null },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet", default: null },
    note: { type: String, default: "", maxlength: 200 },
    payments: { type: [PaymentSchema], default: [] },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["active", "settled"], default: "active" },
  },
  { timestamps: true },
);

DebtSchema.index({ userId: 1, status: 1 });
// For the daily reminders.
DebtSchema.index({ status: 1, dueDate: 1 });
applyIdTransform(DebtSchema);

export const Debt = defineModel<IDebt>("Debt", DebtSchema);
