import mongoose, { Schema } from "mongoose";
import type { ReminderKind } from "@/lib/reminders";
import { applyIdTransform, defineModel } from "@/lib/schema";

const KEEP_SECONDS = 7 * 24 * 60 * 60;

/** A reminder that was claimed for sending, so it is never sent twice. */
export interface IReminderLog {
  /** The installment, recurring rule or debt. */
  sourceId: mongoose.Types.ObjectId;
  /** Due date of the period, YYYY-MM-DD in Vietnam time. */
  period: string;
  kind: ReminderKind;
  createdAt: Date;
}

const ReminderLogSchema = new Schema<IReminderLog>(
  {
    sourceId: { type: Schema.Types.ObjectId, required: true },
    period: { type: String, required: true },
    kind: { type: String, enum: ["due", "late"], required: true },
  },
  { timestamps: true },
);

ReminderLogSchema.index({ sourceId: 1, period: 1, kind: 1 }, { unique: true });
ReminderLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: KEEP_SECONDS });
applyIdTransform(ReminderLogSchema);

export const ReminderLog = defineModel<IReminderLog>("ReminderLog", ReminderLogSchema);
