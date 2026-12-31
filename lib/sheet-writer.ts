import type { CellChange } from "@/lib/group-rows";
import {
  EMPTY_OVERLAY,
  cellKey,
  changedColumn,
  pruneOverlay,
  rowOfKey,
  type AddEntry,
  type CellEntry,
  type EntryStatus,
  type Overlay,
  type RowEntry,
} from "@/lib/sheet-overlay";
import type { GroupRowClient } from "@/types";

/** "gone": the row was deleted. "failed": lost on the way, worth sending again. */
export type SendResult =
  | { ok: true; version: number }
  | { ok: false; reason: "refused" | "gone" | "failed"; message: string };

export interface SheetSender {
  addRow(row: GroupRowClient): Promise<SendResult>;
  saveCell(rowId: string, change: CellChange): Promise<SendResult>;
  deleteRow(rowId: string): Promise<SendResult>;
  /** Something typed here was not accepted and is dropped. */
  onRefused(message: string): void;
  /** Everything is sent: time for fresh data. */
  onIdle(): void;
}

const NO_ANSWER: SendResult = {
  ok: false,
  reason: "failed",
  message: "Không kết nối được, hãy thử lại",
};

const SAVING: EntryStatus = { state: "saving" };
const FAILED: EntryStatus = { state: "failed" };

/** The server has no such row for certain only after its creation was answered. */
function unconfirmed(added: AddEntry | undefined): boolean {
  return added !== undefined && added.status.state !== "saved";
}

/**
 * Sends the changes of one sheet, one at a time and in the order they were made,
 * and keeps the overlay of what is not in the server's data yet. Free of React.
 */
export class SheetWriter {
  private overlay: Overlay = EMPTY_OVERLAY;
  private seq = 0;
  private queue: (() => Promise<void>)[] = [];
  private running = false;
  private listeners = new Set<() => void>();

  constructor(private readonly sender: SheetSender) {}

  getOverlay = (): Overlay => this.overlay;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Also restores a deleted row. `quiet`: the caller reports a refusal itself. */
  addRow(row: GroupRowClient, { quiet = false } = {}): Promise<SendResult> {
    const entry: AddEntry = { seq: ++this.seq, kind: "add", row, status: SAVING };
    this.edit(({ rows }) => rows.set(row.id, entry));
    return new Promise((resolve) => {
      this.enqueue(async () => resolve(await this.sendAdd(entry, quiet)));
    });
  }

  saveCell(rowId: string, change: CellChange): void {
    this.retryCreation(rowId);
    this.queueCell(rowId, change);
  }

  /** True when the row is deleted. */
  deleteRow(rowId: string): Promise<boolean> {
    const before = this.overlay.rows.get(rowId);
    const added = before?.kind === "add" ? before : undefined;
    const seq = ++this.seq;
    this.edit(({ rows }) => rows.set(rowId, { seq, kind: "delete", status: SAVING, added }));
    return new Promise((resolve) => {
      this.enqueue(async () => resolve(await this.sendDelete(rowId)));
    });
  }

  /** Sends a failed cell again; with a row's id, everything of the row that failed. */
  retry(key: string): void {
    const rowId = rowOfKey(key);
    const wholeRow = this.retryCreation(rowId) || key === rowId;
    for (const [at, entry] of this.overlay.cells) {
      if (entry.status.state === "failed" && (at === key || (wholeRow && entry.rowId === rowId))) {
        this.queueCell(rowId, entry.change);
      }
    }
  }

  prune(version: number, rowIds: string[]): void {
    this.set(pruneOverlay(this.overlay, version, rowIds));
  }

  private retryCreation(rowId: string): boolean {
    const entry = this.overlay.rows.get(rowId);
    if (entry?.kind !== "add" || entry.status.state !== "failed") return false;
    void this.addRow(entry.row);
    return true;
  }

  private queueCell(rowId: string, change: CellChange): void {
    const key = cellKey(rowId, changedColumn(change));
    const seq = ++this.seq;
    this.edit(({ cells }) => {
      // Set again at the end, so that a retry keeps the order of typing.
      cells.delete(key);
      cells.set(key, { seq, rowId, change, status: SAVING });
    });
    this.enqueue(() => this.sendCell(key, seq));
  }

  private async sendAdd(entry: AddEntry, quiet: boolean): Promise<SendResult> {
    const { id } = entry.row;
    // Deleted again before it was sent.
    if (this.overlay.rows.get(id)?.seq !== entry.seq) return NO_ANSWER;
    const result = await this.ask(() => this.sender.addRow(entry.row));
    if (!result.ok && result.reason !== "failed") {
      this.dropRow(id);
      if (!quiet) this.sender.onRefused(result.message);
      return result;
    }
    const answered: AddEntry = {
      ...entry,
      status: result.ok ? { state: "saved", version: result.version } : FAILED,
    };
    this.edit(({ rows }) => {
      const current = rows.get(id);
      if (current?.seq === entry.seq) rows.set(id, answered);
      else if (current?.kind === "delete" && current.added?.seq === entry.seq) {
        rows.set(id, { ...current, added: answered });
      }
    });
    return result;
  }

  private async sendCell(key: string, seq: number): Promise<void> {
    const entry = this.overlay.cells.get(key);
    // Typed over, or dropped with its row.
    if (entry?.seq !== seq) return;
    const settle = (status: EntryStatus | null) =>
      this.edit(({ cells }) => {
        if (cells.get(key)?.seq !== seq) return;
        if (status) cells.set(key, { ...entry, status });
        else cells.delete(key);
      });

    const row = this.overlay.rows.get(entry.rowId);
    if (unconfirmed(row?.kind === "delete" ? row.added : row)) {
      settle(FAILED);
      return;
    }
    const result = await this.ask(() => this.sender.saveCell(entry.rowId, entry.change));
    if (result.ok) {
      settle({ state: "saved", version: result.version });
    } else if (result.reason === "failed") {
      settle(FAILED);
    } else {
      if (result.reason === "gone") this.dropRow(entry.rowId);
      else settle(null);
      this.sender.onRefused(result.message);
    }
  }

  private async sendDelete(rowId: string): Promise<boolean> {
    const result = await this.ask(() => this.sender.deleteRow(rowId));
    const entry = this.overlay.rows.get(rowId);
    const added = entry?.kind === "delete" ? entry.added : undefined;
    if (result.ok) {
      this.dropRow(rowId);
      const status: EntryStatus = { state: "saved", version: result.version };
      this.edit(({ rows }) => rows.set(rowId, { seq: ++this.seq, kind: "delete", status }));
      return true;
    }
    if (result.reason === "gone") {
      this.dropRow(rowId);
      // Never created: it is gone as asked.
      if (unconfirmed(added)) return true;
    } else {
      this.edit(({ rows }) => {
        if (!added) rows.delete(rowId);
        else rows.set(rowId, added.status.state === "saving" ? { ...added, status: FAILED } : added);
      });
    }
    this.sender.onRefused(result.message);
    return false;
  }

  private async ask(send: () => Promise<SendResult>): Promise<SendResult> {
    try {
      return await send();
    } catch {
      return NO_ANSWER;
    }
  }

  private dropRow(rowId: string): void {
    this.edit(({ rows, cells }) => {
      rows.delete(rowId);
      for (const [key, entry] of cells) if (entry.rowId === rowId) cells.delete(key);
    });
  }

  private enqueue(work: () => Promise<void>): void {
    this.queue.push(work);
    if (!this.running) void this.run();
  }

  private async run(): Promise<void> {
    this.running = true;
    for (let work = this.queue.shift(); work; work = this.queue.shift()) await work();
    this.running = false;
    this.sender.onIdle();
  }

  private edit(
    change: (next: { rows: Map<string, RowEntry>; cells: Map<string, CellEntry> }) => void,
  ): void {
    const next = { rows: new Map(this.overlay.rows), cells: new Map(this.overlay.cells) };
    change(next);
    this.set(next);
  }

  private set(overlay: Overlay): void {
    if (overlay === this.overlay) return;
    this.overlay = overlay;
    for (const listener of this.listeners) listener();
  }
}
