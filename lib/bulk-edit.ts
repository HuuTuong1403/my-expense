import { setVnDatePart } from "@/lib/date-range";

export const NOTE_MAX_LENGTH = 1000;
export const NOTE_SEPARATOR = " · ";

export function applyNoteEdit(
  existing: string,
  edit: { mode: "replace" | "append"; text: string },
): string {
  const next =
    edit.mode === "replace"
      ? edit.text
      : existing
        ? `${existing}${NOTE_SEPARATOR}${edit.text}`
        : edit.text;
  return next.slice(0, NOTE_MAX_LENGTH);
}

export type BulkEditInput = {
  categoryId?: string;
  date?: string;
  note?: { mode: "replace" | "append"; text: string };
};

export type BulkEditPlan = {
  categoryId?: string;
  occurredAt?: Date;
  note?: string;
};

/**
 * Computes one transaction's new values from its original state. Called once,
 * outside the Mongo transaction, so a retried transaction re-applies the same
 * values instead of appending the note twice.
 */
export function planBulkEdit(
  tx: { note?: string | null; occurredAt: Date },
  edit: BulkEditInput,
): BulkEditPlan {
  const plan: BulkEditPlan = {};
  if (edit.categoryId) plan.categoryId = edit.categoryId;
  if (edit.date) plan.occurredAt = setVnDatePart(tx.occurredAt, edit.date);
  if (edit.note) plan.note = applyNoteEdit(tx.note ?? "", edit.note);
  return plan;
}
