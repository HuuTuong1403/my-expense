import mongoose from "mongoose";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import { paymentOf, periodDate } from "@/lib/installment";
import { isDuplicateKeyError } from "@/lib/mongo-errors";
import { occurredAtOf } from "@/lib/recurrence";
import { Installment, type IInstallment } from "@/models/installment";
import { Transaction } from "@/models/transaction";

export type InstallmentDoc = IInstallment & { _id: mongoose.Types.ObjectId };
/** "has-transaction": the period to be booked already has one. */
export type InstallmentRecordResult = "created" | "already-done" | "has-transaction";

/** Ends the note of an early payoff. */
export const PAYOFF_NOTE_SUFFIX = "(tất toán)";

interface InstallmentRef {
  userId: string;
  id: string;
}

interface Payment {
  period: number;
  amount: number;
  date: string;
  label: string;
}

/**
 * Applies `changes` and books one expense, only while the installment is active
 * with exactly `paidCount` periods paid: parallel calls cannot both match, and
 * the unique index stops a period that already has a transaction.
 *
 * The caller checks due dates, wallet and category.
 */
async function claimAndRecord(
  { userId, id }: InstallmentRef,
  paidCount: number,
  build: (current: InstallmentDoc) => { changes: Partial<IInstallment>; payment: Payment },
): Promise<InstallmentRecordResult> {
  const pending = { _id: id, userId, status: "active" as const, paidCount };
  try {
    return await withMongoTransaction<InstallmentRecordResult>(async (session) => {
      // Read here: an edit landing before the write aborts and retries the lot.
      const current = (await Installment.findOne(pending)
        .session(session)
        .lean()) as unknown as InstallmentDoc | null;
      if (!current) {
        return "already-done";
      }
      const { changes, payment } = build(current);
      const claimed = await Installment.updateOne(pending, { $set: changes }, { session });
      if (claimed.matchedCount === 0) {
        return "already-done";
      }
      const { period, amount, date, label } = payment;
      await Transaction.create(
        [
          {
            userId: current.userId,
            type: "expense",
            amount,
            walletId: current.walletId,
            categoryId: current.categoryId,
            occurredAt: occurredAtOf(date),
            note: `${current.name} ${label}`,
            installmentId: current._id,
            installmentPeriod: period,
          },
        ],
        { session },
      );
      await applyBalanceDelta(
        session,
        userId,
        { type: "expense", amount, walletId: String(current.walletId) },
        1,
      );
      return "created";
    });
  } catch (error) {
    // Caught outside the transaction so that all of it is rolled back.
    if (isDuplicateKeyError(error)) {
      return "has-transaction";
    }
    throw error;
  }
}

/** Pays period `period`, if it is the next one. */
export async function recordPeriod(
  ref: InstallmentRef,
  period: number,
  options: { amount?: number; date?: string } = {},
): Promise<InstallmentRecordResult> {
  return claimAndRecord(ref, period - 1, (current) => ({
    changes: {
      paidCount: period,
      status: period >= current.months ? "completed" : "active",
    },
    payment: {
      period,
      amount: options.amount ?? paymentOf(current, period),
      date: options.date ?? periodDate(current.startDate, period),
      label: `(kỳ ${period}/${current.months})`,
    },
  }));
}

/** Pays off early with one transaction; `paidCount` stays as it is. */
export async function settle(
  ref: InstallmentRef,
  { paidCount, amount, date }: { paidCount: number; amount: number; date: string },
): Promise<InstallmentRecordResult> {
  return claimAndRecord(ref, paidCount, () => ({
    changes: { status: "completed", settledDate: date },
    payment: { period: paidCount + 1, amount, date, label: PAYOFF_NOTE_SUFFIX },
  }));
}
