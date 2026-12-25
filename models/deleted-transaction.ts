import mongoose, { Schema } from "mongoose";
import { applyIdTransform, defineModel } from "@/lib/schema";
import type { ITransaction } from "@/models/transaction";

/** The document exactly as it was stored. */
export type TransactionSnapshot = ITransaction & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

/** A deleted transaction, kept for a day so the delete can be undone. */
export interface IDeletedTransaction {
  userId: mongoose.Types.ObjectId;
  /** Shared by everything removed in one delete. */
  batchId: string;
  deletedAt: Date;
  data: TransactionSnapshot;
}

const DeletedTransactionSchema = new Schema<IDeletedTransaction>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  batchId: { type: String, required: true },
  deletedAt: { type: Date, required: true },
  data: { type: Schema.Types.Mixed, required: true },
});

DeletedTransactionSchema.index({ userId: 1, batchId: 1 });
DeletedTransactionSchema.index({ deletedAt: 1 });
applyIdTransform(DeletedTransactionSchema);

export const DeletedTransaction =
  defineModel<IDeletedTransaction>("DeletedTransaction", DeletedTransactionSchema);
