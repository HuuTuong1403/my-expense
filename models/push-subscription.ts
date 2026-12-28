import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";

/** One row per browser that agreed to receive notifications. */
export interface IPushSubscription {
  userId: mongoose.Types.ObjectId;
  /** Secret address at the browser's push service. */
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: Date;
  updatedAt: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscription>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
  },
  { timestamps: true },
);

PushSubscriptionSchema.index({ userId: 1, updatedAt: -1 });
applyIdTransform(PushSubscriptionSchema);

export const PushSubscription = defineModel<IPushSubscription>(
  "PushSubscription",
  PushSubscriptionSchema,
);
