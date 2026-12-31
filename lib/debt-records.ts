import mongoose from "mongoose";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import { toVnDateKey } from "@/lib/date-range";
import { cleanPerson, debtNote, MAX_PAYMENTS, moneyDirection, type DebtEntry } from "@/lib/debt";
import { occurredAtOf } from "@/lib/recurrence";
import { Debt, type IDebt } from "@/models/debt";
import { Transaction } from "@/models/transaction";
import type { DebtDirection, DebtStatus } from "@/types";

// Every write of a debt, its transactions and the wallet balances goes through
// here. The caller validates input, checks the wallet and words the errors;
// "changed" means a condition no longer holds and nothing was written.
// Operations in a session run one after another, and ids and times are made
// outside the transaction because its callback may be retried.

export interface DebtRef {
  userId: string;
  id: string;
}

export interface DebtFields {
  person: string;
  amount: number;
  date: string;
  dueDate: string | null;
  walletId: string | null;
  note: string;
}

export type DebtWriteResult = "ok" | "changed";

type DebtDoc = IDebt & { _id: mongoose.Types.ObjectId };

interface Entry {
  debtId: mongoose.Types.ObjectId;
  debtPaymentId: mongoose.Types.ObjectId | null;
  amount: number;
  walletId: string;
  occurredAt: Date;
}

/** The current time for today, the usual fixed hour for another day. */
function timeOf(date: string): Date {
  const now = new Date();
  return date === toVnDateKey(now) ? now : occurredAtOf(date);
}

function statusOf(paidAmount: number, amount: number): DebtStatus {
  return paidAmount === amount ? "settled" : "active";
}

async function findDebt(
  session: mongoose.ClientSession,
  filter: Record<string, unknown>,
): Promise<DebtDoc | null> {
  return (await Debt.findOne(filter).session(session).lean()) as unknown as DebtDoc | null;
}

/** Books one "debt" transaction and moves its wallet. */
async function book(
  session: mongoose.ClientSession,
  userId: string,
  debt: { direction: DebtDirection; person: string; note: string },
  { debtId, debtPaymentId, amount, walletId, occurredAt }: Entry,
): Promise<void> {
  const entry: DebtEntry = debtPaymentId ? "payment" : "opening";
  const out = moneyDirection(debt.direction, entry) === "out";
  const money = {
    type: "debt" as const,
    amount,
    fromWalletId: out ? walletId : null,
    toWalletId: out ? null : walletId,
  };
  await Transaction.create(
    [{ ...money, userId, occurredAt, note: debtNote(debt, entry), debtId, debtPaymentId }],
    { session },
  );
  await applyBalanceDelta(session, userId, money, 1);
}

/** Removes the matching transactions of a debt and gives their money back. */
async function unbook(
  session: mongoose.ClientSession,
  userId: string,
  filter: { debtId: mongoose.Types.ObjectId; debtPaymentId?: mongoose.Types.ObjectId | null },
): Promise<void> {
  const rows = await Transaction.find({ ...filter, userId }).session(session).lean();
  for (const row of rows) {
    await applyBalanceDelta(
      session,
      userId,
      {
        type: "debt",
        amount: row.amount,
        fromWalletId: row.fromWalletId ? String(row.fromWalletId) : null,
        toWalletId: row.toWalletId ? String(row.toWalletId) : null,
      },
      -1,
    );
  }
  await Transaction.deleteMany({ ...filter, userId }, { session });
}

export async function createDebt(
  userId: string,
  input: DebtFields & { direction: DebtDirection },
): Promise<string> {
  const debtId = new mongoose.Types.ObjectId();
  const occurredAt = timeOf(input.date);
  const debt = { ...input, person: cleanPerson(input.person) };
  await withMongoTransaction(async (session) => {
    await Debt.create([{ ...debt, _id: debtId, userId }], { session });
    if (debt.walletId) {
      await book(session, userId, debt, {
        debtId,
        debtPaymentId: null,
        amount: debt.amount,
        walletId: debt.walletId,
        occurredAt,
      });
    }
  });
  return String(debtId);
}

/** Pays part or all of what is left, if `paidAmount` is still what was paid. */
export async function payDebt(
  { userId, id }: DebtRef,
  input: { paidAmount: number; amount: number; date: string; walletId: string | null },
): Promise<DebtWriteResult> {
  const { paidAmount, amount, date, walletId } = input;
  const paymentId = new mongoose.Types.ObjectId();
  const occurredAt = timeOf(date);
  const pending = { _id: id, userId, status: "active" as const, paidAmount };
  return withMongoTransaction<DebtWriteResult>(async (session) => {
    const current = await findDebt(session, pending);
    if (
      !current ||
      amount > current.amount - paidAmount ||
      current.payments.length >= MAX_PAYMENTS
    ) {
      return "changed";
    }
    const paid = paidAmount + amount;
    const claimed = await Debt.updateOne(
      pending,
      {
        $push: { payments: { _id: paymentId, amount, date, walletId } },
        $set: { paidAmount: paid, status: statusOf(paid, current.amount) },
      },
      { session },
    );
    if (claimed.matchedCount === 0) {
      return "changed";
    }
    if (walletId) {
      await book(session, userId, current, {
        debtId: current._id,
        debtPaymentId: paymentId,
        amount,
        walletId,
        occurredAt,
      });
    }
    return "ok";
  });
}

export async function removePayment(
  { userId, id }: DebtRef,
  paymentId: string,
): Promise<DebtWriteResult> {
  const present = { _id: id, userId, "payments._id": paymentId };
  return withMongoTransaction<DebtWriteResult>(async (session) => {
    const current = await findDebt(session, present);
    const payment = current?.payments.find((item) => String(item._id) === paymentId);
    if (!current || !payment) {
      return "changed";
    }
    const paid = current.paidAmount - payment.amount;
    const claimed = await Debt.updateOne(
      present,
      {
        $pull: { payments: { _id: payment._id } },
        $set: { paidAmount: paid, status: statusOf(paid, current.amount) },
      },
      { session },
    );
    if (claimed.matchedCount === 0) {
      return "changed";
    }
    await unbook(session, userId, { debtId: current._id, debtPaymentId: payment._id });
    return "ok";
  });
}

/**
 * Edits a debt, if `paidAmount` is still what was paid. The opening transaction
 * is booked again only when its money or day changed; the others keep
 * everything but their notes.
 */
export async function updateDebt(
  { userId, id }: DebtRef,
  paidAmount: number,
  fields: DebtFields,
): Promise<DebtWriteResult> {
  const { amount, date, dueDate, walletId, note } = fields;
  const person = cleanPerson(fields.person);
  const newTime = timeOf(date);
  const pending = { _id: id, userId, paidAmount };
  return withMongoTransaction<DebtWriteResult>(async (session) => {
    const current = await findDebt(session, pending);
    if (!current || amount < paidAmount) {
      return "changed";
    }
    const claimed = await Debt.updateOne(
      pending,
      {
        $set: {
          person,
          amount,
          date,
          dueDate,
          walletId,
          note,
          status: statusOf(paidAmount, amount),
        },
      },
      { session },
    );
    if (claimed.matchedCount === 0) {
      return "changed";
    }
    const debt = { direction: current.direction, person, note };
    const opening = { debtId: current._id, debtPaymentId: null };
    const oldWalletId = current.walletId ? String(current.walletId) : null;
    if (amount !== current.amount || date !== current.date || walletId !== oldWalletId) {
      const old = await Transaction.findOne({ ...opening, userId }).session(session).lean();
      await unbook(session, userId, opening);
      if (walletId) {
        await book(session, userId, debt, {
          ...opening,
          amount,
          walletId,
          occurredAt: old && date === current.date ? old.occurredAt : newTime,
        });
      }
    }
    await Transaction.updateMany(
      { ...opening, userId },
      { $set: { note: debtNote(debt, "opening") } },
      { session },
    );
    await Transaction.updateMany(
      { userId, debtId: current._id, debtPaymentId: { $ne: null } },
      { $set: { note: debtNote(debt, "payment") } },
      { session },
    );
    return "ok";
  });
}

/** Deletes a debt with all its transactions. */
export async function removeDebt({ userId, id }: DebtRef): Promise<DebtWriteResult> {
  return withMongoTransaction<DebtWriteResult>(async (session) => {
    const current = await Debt.findOneAndDelete({ _id: id, userId }, { session });
    if (!current) {
      return "changed";
    }
    await unbook(session, userId, { debtId: current._id });
    return "ok";
  });
}
