import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";
import type { CategoryKind } from "@/types";

export interface IQuickTemplate {
  userId: mongoose.Types.ObjectId;
  name: string;
  type: CategoryKind;
  amount: number;
  walletId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  /** Shown as a shortcut on the overview. */
  onHome: boolean;
}

const QuickTemplateSchema = new Schema<IQuickTemplate>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    type: { type: String, enum: ["income", "expense"], required: true },
    amount: { type: Number, required: true, min: 0 },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    onHome: { type: Boolean, default: false },
  },
  { timestamps: true },
);

QuickTemplateSchema.index({ userId: 1, createdAt: 1 });
applyIdTransform(QuickTemplateSchema);

export const QuickTemplate =
  defineModel<IQuickTemplate>("QuickTemplate", QuickTemplateSchema);
