import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";

export interface IGroupExpense {
  groupId: mongoose.Types.ObjectId;
  /** YYYY-MM-DD in Vietnam time. */
  date: string;
  /** Member id, "fund", or null when not chosen. */
  payer: string | null;
  what: string;
  amount: number;
  /**
   * Typed cells only, by member id. A map, so that one cell can be written with
   * $set / $unset on `shares.<id>`; lean reads give a plain object.
   */
  shares: Record<string, number>;
}

const GroupExpenseSchema = new Schema<IGroupExpense>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: "ExpenseGroup", required: true },
    date: { type: String, required: true },
    payer: { type: String, default: null },
    what: { type: String, default: "", maxlength: 200 },
    amount: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    shares: {
      type: Map,
      of: { type: Number, min: 0, validate: Number.isInteger },
      default: {},
    },
  },
  // minimize would drop an empty `shares` from the stored row.
  { timestamps: true, minimize: false },
);

// Rows are listed in the order they were created.
GroupExpenseSchema.index({ groupId: 1, _id: 1 });
applyIdTransform(GroupExpenseSchema);

export const GroupExpense = defineModel<IGroupExpense>("GroupExpense", GroupExpenseSchema);
