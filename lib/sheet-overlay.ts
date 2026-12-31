import type { CellChange } from "@/lib/group-rows";
import { shareColumn, type SheetColumn } from "@/lib/sheet-navigation";
import type { GroupRowClient, GroupView } from "@/types";

// What was typed on this device but is not in the server's data yet, and how it
// is laid over that data. Pure.

/** "saved" stays until a view with at least that version arrives, so nothing flickers back. */
export type EntryStatus =
  /** `slow`: for so long that it has to be said. */
  | { state: "saving"; slow?: true }
  | { state: "failed" }
  | { state: "saved"; version: number };

export interface CellEntry {
  /** Tells a newer change of the same cell from an older one still on its way. */
  seq: number;
  rowId: string;
  change: CellChange;
  status: EntryStatus;
}

export interface AddEntry {
  seq: number;
  kind: "add";
  row: GroupRowClient;
  status: EntryStatus;
  /** The version of the delete that this undoes: older data still has the row. */
  since?: number;
}

export interface DeleteEntry {
  seq: number;
  kind: "delete";
  status: EntryStatus;
  /** The row's own creation, when the server may not have it yet. */
  added?: AddEntry;
}

export type RowEntry = AddEntry | DeleteEntry;

export interface Overlay {
  rows: ReadonlyMap<string, RowEntry>;
  cells: ReadonlyMap<string, CellEntry>;
}

export const EMPTY_OVERLAY: Overlay = { rows: new Map(), cells: new Map() };

export function cellKey(rowId: string, column: SheetColumn): string {
  return `${rowId}:${column}`;
}

/** The row of a cell key; a row id is its own key. */
export function rowOfKey(key: string): string {
  return key.split(":", 1)[0];
}

export function changedColumn(change: CellChange): SheetColumn {
  return change.field === "share" ? shareColumn(change.memberId) : change.field;
}

export function applyChange(row: GroupRowClient, change: CellChange): GroupRowClient {
  if (change.field !== "share") return { ...row, [change.field]: change.value };
  const shares = { ...row.shares };
  if (change.value === null) delete shares[change.memberId];
  else shares[change.memberId] = change.value;
  return { ...row, shares };
}

/** The server's data already includes this entry. */
function isIncluded(status: EntryStatus, version: number): boolean {
  return status.state === "saved" && status.version <= version;
}

/** The rows to show. Rows without waiting changes keep their identity. */
export function applyOverlay(
  rows: GroupRowClient[],
  version: number,
  overlay: Overlay,
): GroupRowClient[] {
  if (overlay.rows.size === 0 && overlay.cells.size === 0) return rows;
  const shown = new Map(rows.map((row) => [row.id, row]));
  let added = false;
  for (const [id, entry] of overlay.rows) {
    if (isIncluded(entry.status, version)) continue;
    if (entry.kind === "delete") {
      shown.delete(id);
    } else if (!shown.has(id)) {
      shown.set(id, entry.row);
      added = true;
    }
  }
  for (const entry of overlay.cells.values()) {
    const row = shown.get(entry.rowId);
    if (row && !isIncluded(entry.status, version)) {
      shown.set(entry.rowId, applyChange(row, entry.change));
    }
  }
  const list = [...shown.values()];
  // The server sorts by id too.
  return added ? list.sort((a, b) => (a.id < b.id ? -1 : 1)) : list;
}

/** Created here without an answer yet, but the arrived data has the row. */
function hasArrived(
  entry: RowEntry | undefined,
  version: number,
  rowId: string,
  existing: ReadonlySet<string>,
): boolean {
  return (
    entry?.kind === "add" &&
    entry.status.state !== "saved" &&
    existing.has(rowId) &&
    version > (entry.since ?? -1)
  );
}

/** Rows whose creation turns out to be done. Cells may still be waiting for it. */
export function arrivedRows(overlay: Overlay, version: number, rowIds: string[]): string[] {
  const existing = new Set(rowIds);
  return [...overlay.rows]
    .filter(([rowId, entry]) => hasArrived(entry, version, rowId, existing))
    .map(([rowId]) => rowId);
}

/** Rows with text that is not saved, which are no longer in the arrived data: deleted elsewhere. */
export function lostRows(overlay: Overlay, version: number, rowIds: string[]): string[] {
  const existing = new Set(rowIds);
  const lost = [...overlay.cells.values()].filter(
    ({ rowId, status }) =>
      status.state !== "saved" && !existing.has(rowId) && !hasOwnEntry(overlay, rowId, version),
  );
  return [...new Set(lost.map((entry) => entry.rowId))];
}

/** Created or deleted here, which the arrived data does not know yet. */
function hasOwnEntry(overlay: Overlay, rowId: string, version: number): boolean {
  const entry = overlay.rows.get(rowId);
  return entry !== undefined && !isIncluded(entry.status, version);
}

/** Forgets what the arrived data includes, and the cells of rows that are gone. */
export function pruneOverlay(overlay: Overlay, version: number, rowIds: string[]): Overlay {
  const existing = new Set(rowIds);
  const rows = new Map<string, RowEntry>();
  let changed = false;
  for (const [rowId, entry] of overlay.rows) {
    if (isIncluded(entry.status, version) || hasArrived(entry, version, rowId, existing)) {
      changed = true;
    } else if (entry.kind === "delete" && hasArrived(entry.added, version, rowId, existing)) {
      const { seq, kind, status } = entry;
      rows.set(rowId, { seq, kind, status });
      changed = true;
    } else {
      rows.set(rowId, entry);
    }
  }
  const cells = new Map(
    [...overlay.cells].filter(
      ([, { rowId, status }]) =>
        !isIncluded(status, version) && (existing.has(rowId) || rows.has(rowId)),
    ),
  );
  return changed || cells.size !== overlay.cells.size ? { rows, cells } : overlay;
}

/** The view to keep when `next` arrives: never an older version of the same sheet. */
export function newerView(current: GroupView | undefined, next: GroupView): GroupView {
  return current?.state === "sheet" &&
    next.state === "sheet" &&
    current.sheet.id === next.sheet.id &&
    current.sheet.version > next.sheet.version
    ? current
    : next;
}
