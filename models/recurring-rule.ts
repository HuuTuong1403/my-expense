import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";
import type {
  CategoryKind,
  RecurringFrequency,
  RecurringIssue,
  RecurringMode,
  RecurringStatus,
} from "@/types";

export interface IRecurringRule {
  userId: mongoose.Types.ObjectId;
  name: string;
  type: CategoryKind;
  amount: number;
  walletId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  frequency: RecurringFrequency;
  /** Anchor of every period, YYYY-MM-DD in Vietnam time. */
  startDate: string;
  /** Oldest period not handled yet. */
  nextDate: string;
  mode: RecurringMode;
  status: RecurringStatus;
  /** Why the system paused the rule. */
  issue: RecurringIssue;
}

const RecurringRuleSchema = new Schema<IRecurringRule>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    type: { type: String, enum: ["income", "expense"], required: true },
    amount: { type: Number, required: true, min: 0 },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    frequency: { type: String, enum: ["week", "month", "year"], required: true },
    startDate: { type: String, required: true },
    nextDate: { type: String, required: true },
    mode: { type: String, enum: ["auto", "confirm"], required: true },
    status: { type: String, enum: ["active", "paused"], default: "active" },
    issue: { type: String, enum: ["wallet", "category", null], default: null },
  },
  { timestamps: true },
);

RecurringRuleSchema.index({ userId: 1, status: 1, nextDate: 1 });
RecurringRuleSchema.index({ status: 1, mode: 1, nextDate: 1 });
applyIdTransform(RecurringRuleSchema);

export const RecurringRule =
  defineModel<IRecurringRule>("RecurringRule", RecurringRuleSchema);
