// Where the cursor of the group sheet goes. Pure.

export type SheetColumn = "date" | "payer" | "what" | "amount" | `share:${string}`;

export interface CellAt {
  rowId: string;
  column: SheetColumn;
}

export type Move = "next" | "previous" | "down";

export function shareColumn(memberId: string): SheetColumn {
  return `share:${memberId}`;
}

/** The member of a share column; null for the other columns. */
export function shareMember(column: SheetColumn): string | null {
  return column.startsWith("share:") ? column.slice("share:".length) : null;
}

export function isMoneyColumn(column: SheetColumn): boolean {
  return column === "amount" || column.startsWith("share:");
}

/** The columns in the order they are shown, which is also the order of Tab. */
export function sheetColumns(memberIds: string[], wide: boolean): SheetColumn[] {
  const fixed: SheetColumn[] = wide
    ? ["date", "payer", "what", "amount"]
    : ["what", "amount", "payer", "date"];
  return [...fixed, ...memberIds.map(shareColumn)];
}

/** null: past the last cell, the caller adds a row. */
export function moveCell(
  at: CellAt,
  move: Move,
  rowIds: string[],
  columns: SheetColumn[],
): CellAt | null {
  const row = rowIds.indexOf(at.rowId);
  const column = columns.indexOf(at.column);
  if (row < 0 || column < 0) return at;
  if (move === "down") {
    return row + 1 < rowIds.length ? { rowId: rowIds[row + 1], column: at.column } : null;
  }
  const target = row * columns.length + column + (move === "next" ? 1 : -1);
  if (target < 0) return at;
  if (target >= rowIds.length * columns.length) return null;
  return {
    rowId: rowIds[Math.floor(target / columns.length)],
    column: columns[target % columns.length],
  };
}
