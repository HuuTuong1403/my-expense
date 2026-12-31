import type mongoose from "mongoose";
import { withMongoTransaction } from "@/lib/balance";
import {
  isObjectId,
  writeFilter,
  type ExpenseGroupDoc,
  type GroupRef,
  type Visitor,
} from "@/lib/group-access";
import { FUND } from "@/lib/group-split";
import { ExpenseGroup, type IExpenseGroup } from "@/models/expense-group";
import { GroupExpense } from "@/models/group-expense";
import type { GroupRowClient } from "@/types";

// Writes of the rows of a shared sheet. The caller has connected to the database
// and validated the format of the input; who the payer and the typed cells
// belong to is checked here, against the group as it is inside the transaction.

export type RowInput = Omit<GroupRowClient, "id"> & { id: string };

/** A null "share" value hands the cell back to the automatic split. */
export type CellChange =
  | { field: "date" | "what"; value: string }
  | { field: "payer"; value: string | null }
  | { field: "amount"; value: number }
  | { field: "share"; memberId: string; value: number | null };

export type WriteResult =
  | { version: number; channelKey: string }
  | "denied"
  | "gone"
  | "full"
  | "invalid";

const MAX_ROWS = 500;

/** Carries a result with nothing written out of the transaction, which rolls it back. */
class Unwritten extends Error {
  constructor(readonly result: WriteResult) {
    super("unwritten");
  }
}

/**
 * Runs one write of the sheet. The group is updated first, under the condition
 * that the visitor may write: a change of mode, link, names or members made at
 * the same time conflicts with it, so one of the two runs again on fresh data.
 * It also makes writes of one group take turns.
 */
async function writeSheet(
  ref: GroupRef,
  visitor: Visitor,
  work: (group: ExpenseGroupDoc, session: mongoose.ClientSession) => Promise<void>,
): Promise<WriteResult> {
  const filter = writeFilter(ref, visitor);
  if (!filter) return "denied";
  try {
    return await withMongoTransaction<WriteResult>(async (session) => {
      const group = await ExpenseGroup.findOneAndUpdate(
        filter,
        { $inc: { version: 1 } },
        { new: true, session },
      ).lean();
      if (!group) return "denied";
      await work(group as ExpenseGroupDoc, session);
      return { version: group.version, channelKey: group.channelKey };
    });
  } catch (error) {
    if (error instanceof Unwritten) return error.result;
    throw error;
  }
}

function isMember(group: IExpenseGroup, id: unknown): boolean {
  return group.members.some((member) => String(member._id) === id);
}

function isPayer(group: IExpenseGroup, payer: unknown): boolean {
  return payer === null || (payer === FUND ? group.fundEnabled : isMember(group, payer));
}

/**
 * Sending a row again, after a lost answer or to undo a delete, is safe. Twins
 * sent at once take turns on the group, so the second finds the row. If another
 * group takes the id meanwhile, the insert is a write conflict: the transaction
 * runs again and sees it.
 */
export async function addRow(
  ref: GroupRef,
  visitor: Visitor,
  row: RowInput,
): Promise<WriteResult> {
  const { id, date, payer, what, amount, shares } = row;
  return writeSheet(ref, visitor, async (group, session) => {
    if (!isObjectId(id)) throw new Unwritten("invalid");
    const existing = await GroupExpense.findById(id, { groupId: 1 }).session(session).lean();
    if (existing) {
      if (String(existing.groupId) !== String(group._id)) throw new Unwritten("invalid");
      // Rolled back, so the version stays one below.
      throw new Unwritten({ version: group.version - 1, channelKey: group.channelKey });
    }
    if (!isPayer(group, payer) || !Object.keys(shares).every((key) => isMember(group, key))) {
      throw new Unwritten("invalid");
    }
    const count = await GroupExpense.countDocuments({ groupId: group._id }).session(session);
    if (count >= MAX_ROWS) throw new Unwritten("full");
    await GroupExpense.create(
      [{ _id: id, groupId: group._id, date, payer, what, amount, shares }],
      { session },
    );
  });
}

/** The update of one cell; null when the change is not one of the sheet's. */
function cellUpdate(group: IExpenseGroup, change: CellChange) {
  switch (change.field) {
    case "date":
    case "what":
    case "amount":
      return { $set: { [change.field]: change.value } };
    case "payer":
      return isPayer(group, change.value) ? { $set: { payer: change.value } } : null;
    case "share": {
      // Checked before it becomes part of a path.
      if (!isMember(group, change.memberId)) return null;
      const path = `shares.${change.memberId}`;
      return change.value === null ? { $unset: { [path]: 1 } } : { $set: { [path]: change.value } };
    }
    default:
      return null;
  }
}

/** Writes one cell, so that two people in two cells of a row keep both. */
export async function setCell(
  ref: GroupRef,
  visitor: Visitor,
  rowId: string,
  change: CellChange,
): Promise<WriteResult> {
  return writeSheet(ref, visitor, async (group, session) => {
    if (!isObjectId(rowId)) throw new Unwritten("gone");
    const update = cellUpdate(group, change);
    if (!update) throw new Unwritten("invalid");
    const changed = await GroupExpense.updateOne({ _id: rowId, groupId: group._id }, update, {
      session,
      runValidators: true,
    });
    if (changed.matchedCount === 0) throw new Unwritten("gone");
  });
}

export async function deleteRow(
  ref: GroupRef,
  visitor: Visitor,
  rowId: string,
): Promise<WriteResult> {
  return writeSheet(ref, visitor, async (group, session) => {
    if (!isObjectId(rowId)) throw new Unwritten("gone");
    const removed = await GroupExpense.deleteOne(
      { _id: rowId, groupId: group._id },
      { session },
    );
    if (removed.deletedCount === 0) throw new Unwritten("gone");
  });
}
