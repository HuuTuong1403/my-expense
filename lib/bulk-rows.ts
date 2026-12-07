import type { CategorySource } from "@/lib/category-hint";
import type { ReceiptImage } from "@/lib/receipt-image";
import type { TransactionInput } from "@/lib/validations/transaction";

export interface BulkRow {
  key: string;
  type: "expense" | "income";
  amount: number | "";
  categoryId: string;
  categorySource: CategorySource;
  walletId: string;
  walletTouched: boolean;
  occurredAt: Date;
  dateTouched: boolean;
  note: string;
  receipt: ReceiptImage | null;
  uploading: boolean;
}

let nextKey = 0;

export function createRow(defaults: { walletId: string; occurredAt: Date }): BulkRow {
  nextKey += 1;
  return {
    key: `row-${nextKey}`,
    type: "expense",
    amount: "",
    categoryId: "",
    categorySource: null,
    walletId: defaults.walletId,
    walletTouched: false,
    occurredAt: defaults.occurredAt,
    dateTouched: false,
    note: "",
    receipt: null,
    uploading: false,
  };
}

export function isBlankRow(row: BulkRow): boolean {
  return (
    row.amount === "" && !row.categoryId && !row.note.trim() && !row.receipt
  );
}

/** Payloads for non-blank rows; indexMap[i] is the display index of payload i. */
export function toPayloads(rows: BulkRow[]): {
  payloads: TransactionInput[];
  indexMap: number[];
} {
  const payloads: TransactionInput[] = [];
  const indexMap: number[] = [];
  rows.forEach((row, index) => {
    if (isBlankRow(row)) {
      return;
    }
    payloads.push({
      type: row.type,
      amount: row.amount === "" ? 0 : row.amount,
      walletId: row.walletId,
      fromWalletId: null,
      toWalletId: null,
      categoryId: row.categoryId,
      occurredAt: row.occurredAt.toISOString(),
      note: row.note,
      receiptUrl: row.receipt?.url ?? null,
      receiptPublicId: row.receipt?.publicId ?? null,
    });
    indexMap.push(index);
  });
  return { payloads, indexMap };
}

export function mapRowErrors(
  rowErrors: Record<number, string>,
  indexMap: number[],
): Record<number, string> {
  const mapped: Record<number, string> = {};
  for (const [payloadIndex, message] of Object.entries(rowErrors)) {
    const displayIndex = indexMap[Number(payloadIndex)];
    if (displayIndex !== undefined) {
      mapped[displayIndex] = message;
    }
  }
  return mapped;
}

export function summarizeRows(rows: BulkRow[]): {
  count: number;
  expense: number;
  income: number;
} {
  let count = 0;
  let expense = 0;
  let income = 0;
  for (const row of rows) {
    if (isBlankRow(row)) {
      continue;
    }
    count += 1;
    const amount = row.amount === "" ? 0 : row.amount;
    if (row.type === "expense") {
      expense += amount;
    } else {
      income += amount;
    }
  }
  return { count, expense, income };
}
