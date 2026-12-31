import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";
import type { GroupMode } from "@/types";

export interface IGroupMember {
  _id: mongoose.Types.ObjectId;
  name: string;
  /** Both identities are null while nobody holds the name. */
  userId: mongoose.Types.ObjectId | null;
  /** SHA-256 of the device cookie. */
  deviceHash: string | null;
  joinedAt: Date | null;
}

export interface IExpenseGroup {
  ownerId: mongoose.Types.ObjectId;
  name: string;
  /** Kept as is so the owner can see the link again; never log it. */
  linkToken: string;
  /** Realtime channel, replaced together with the link. */
  channelKey: string;
  mode: GroupMode;
  /** The first member is always the owner. */
  members: IGroupMember[];
  fundEnabled: boolean;
  fundPerPerson: number;
  /** +1 on every change of the group or its sheet. */
  version: number;
  /** +1 only when the owner edits the group, to spot a stale edit form. */
  settingsVersion: number;
}

const wholeNumber = {
  type: Number,
  default: 0,
  min: 0,
  validate: Number.isInteger,
};

const MemberSchema = new Schema<IGroupMember>({
  name: { type: String, required: true, trim: true, maxlength: 30 },
  userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  deviceHash: { type: String, default: null },
  joinedAt: { type: Date, default: null },
});

const ExpenseGroupSchema = new Schema<IExpenseGroup>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    linkToken: { type: String, required: true },
    channelKey: { type: String, required: true },
    mode: { type: String, enum: ["read", "edit"], default: "edit" },
    members: {
      type: [MemberSchema],
      validate: (members: unknown[]) => members.length >= 2 && members.length <= 20,
    },
    fundEnabled: { type: Boolean, default: false },
    fundPerPerson: wholeNumber,
    version: wholeNumber,
    settingsVersion: wholeNumber,
  },
  { timestamps: true },
);

ExpenseGroupSchema.index({ linkToken: 1 }, { unique: true });
ExpenseGroupSchema.index({ ownerId: 1 });
applyIdTransform(ExpenseGroupSchema);

export const ExpenseGroup = defineModel<IExpenseGroup>("ExpenseGroup", ExpenseGroupSchema);
