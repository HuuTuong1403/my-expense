import mongoose, { Schema, models, model } from "mongoose";
import { applyIdTransform } from "@/lib/schema";
import type { CategoryKind } from "@/types";

export interface ICategory {
  userId: mongoose.Types.ObjectId;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  parentId: mongoose.Types.ObjectId | null;
  sortOrder: number;
  isSystem: boolean;
}

const CategorySchema = new Schema<ICategory>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    kind: { type: String, required: true },
    icon: { type: String, required: true, default: "MdCategory" },
    color: { type: String, required: true, default: "#64748b" },
    parentId: { type: Schema.Types.ObjectId, ref: "Category", default: null },
    sortOrder: { type: Number, required: true, default: 0 },
    isSystem: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);

CategorySchema.index({ userId: 1, kind: 1, sortOrder: 1 });
applyIdTransform(CategorySchema);

export const Category =
  (models.Category as mongoose.Model<ICategory>) ||
  model<ICategory>("Category", CategorySchema);
