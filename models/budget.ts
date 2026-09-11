import mongoose, { Schema, models, model } from "mongoose";
import { applyIdTransform } from "@/lib/schema";

export interface IBudget {
  userId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  year: number;
  month: number;
  amount: number;
}

const BudgetSchema = new Schema<IBudget>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    year: { type: Number, required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    amount: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

BudgetSchema.index(
  { userId: 1, categoryId: 1, year: 1, month: 1 },
  { unique: true },
);
applyIdTransform(BudgetSchema);

export const Budget =
  (models.Budget as mongoose.Model<IBudget>) ||
  model<IBudget>("Budget", BudgetSchema);
