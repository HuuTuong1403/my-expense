import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";

export interface IReceiptOcrUsage {
  userId: mongoose.Types.ObjectId;
  /** Vietnam calendar day, YYYY-MM-DD. */
  day: string;
  count: number;
}

const ReceiptOcrUsageSchema = new Schema<IReceiptOcrUsage>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    day: { type: String, required: true },
    count: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);

ReceiptOcrUsageSchema.index({ userId: 1, day: 1 }, { unique: true });

applyIdTransform(ReceiptOcrUsageSchema);

export const ReceiptOcrUsage = defineModel<IReceiptOcrUsage>(
  "ReceiptOcrUsage",
  ReceiptOcrUsageSchema,
);
