import { ROW_GONE } from "@/lib/group-form";
import type { CellChange } from "@/lib/group-rows";
import {
  EMPTY_OVERLAY,
  arrivedRows,
  cellKey,
  changedColumn,
  lostRows,
  pruneOverlay,
  rowOfKey,
  type AddEntry,
  type CellEntry,
  type EntryStatus,
  type Overlay,
  type RowEntry,
} from "@/lib/sheet-overlay";
import {
  GIVE_UP_MS,
  NO_ANSWER,
  answerInTime,
  type SendResult,
  type SheetSender,
} from "@/lib/sheet-sender";
import type { GroupRowClient } from "@/types";

const SAVING: EntryStatus = { state: "saving" };
const FAILED: EntryStatus = { state: "failed" };

/** How long a change may wait before that is said. */
const SLOW_MS = 3_000;

/** What the server is known to have received for one cell. */
interface Confirmed {
  seq: number;
  change: CellChange;
  version: number;
  /** The highest version any save of this cell got. */
  top: number;
}

/** The server has no such row for certain only after its creation was answered. */
function unconfirmed(added: AddEntry | undefined): boolean {
  return added !== undefined && added.status.state !== "saved";
}

/**
 * Sends the changes of one sheet, one at a time and in the order they were made,
 * and keeps the overlay of what is not in the server's data yet. Free of React.
 *
 * A request without an answer is given up after a while, so that the next one
 * can go. Its answer still counts when it comes, and only for its own change.
 */
export class SheetWriter {
  private overlay: Overlay = EMPTY_OVERLAY;
  private seq = 0;
  private queue: (() => Promise<void>)[] = [];
  private running = false;
  private listeners = new Set<() => void>();
  private confirmed = new Map<string, Confirmed>();
  /** Rows deleted here and not restored. */
  private deleted = new Set<string>();

  constructor(private readonly sender: SheetSender) {}

  getOverlay = (): Overlay => this.overlay;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Also restores a deleted row. `quiet`: the caller reports a refusal itself. */
  addRow(row: GroupRowClient, { quiet = false } = {}): Promise<SendResult> {
    const before = this.overlay.rows.get(row.id);
    const since =
      before?.kind === "add"
        ? before.since
        : before?.status.state === "saved"
          ? before.status.version
          : undefined;
    const entry: AddEntry = { seq: ++this.seq, kind: "add", row, status: SAVING, since };
    this.deleted.delete(row.id);
    this.edit(({ rows }) => rows.set(row.id, entry));
    this.watch(entry.seq);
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
    this.watch(seq);
    return new Promise((resolve) => {
      this.enqueue(async () => resolve(await this.sendDelete(rowId)));
    });
  }

  /** Sends a failed cell again; with a row's id, everything of the row that failed. */
  retry(key: string): void {
    const rowId = rowOfKey(key);
    if (this.retryCreation(rowId)) return;
    for (const [at, entry] of this.overlay.cells) {
      if (entry.status.state === "failed" && (at === key || (key === rowId && entry.rowId === key))) {
        this.queueCell(rowId, entry.change);
      }
    }
  }

  /** Fresh data arrived. */
  prune(version: number, rowIds: string[]): void {
    const lost = lostRows(this.overlay, version, rowIds);
    const arrived = arrivedRows(this.overlay, version, rowIds);
    this.set(pruneOverlay(this.overlay, version, rowIds));
    for (let i = 0; i < lost.length; i++) this.sender.onRefused(ROW_GONE);
    // Created after all, only the answer was lost: from now on rows like any other.
    arrived.forEach((rowId) => this.resendCells(rowId));
  }

  /**
   * Forgets what could not be sent, for when the person may not write any more.
   * What is still on its way is left to the server's answer. True if anything was lost.
   */
  discardFailed(): boolean {
    const rows = [...this.overlay.rows].filter(([, { status }]) => status.state === "failed");
    const cells = [...this.overlay.cells].filter(([, { status }]) => status.state === "failed");
    if (rows.length + cells.length === 0) return false;
    this.edit((next) => cells.forEach(([key]) => next.cells.delete(key)));
    rows.forEach(([rowId]) => this.dropRow(rowId));
    return true;
  }

  /** Creates a row again that could not be, then its cells: they were waiting for it. */
  private retryCreation(rowId: string): boolean {
    const entry = this.overlay.rows.get(rowId);
    if (entry?.kind !== "add" || entry.status.state !== "failed") return false;
    void this.addRow(entry.row);
    this.resendCells(rowId);
    return true;
  }

  private resendCells(rowId: string): void {
    for (const entry of [...this.overlay.cells.values()]) {
      if (entry.rowId === rowId && entry.status.state !== "saved") {
        this.queueCell(rowId, entry.change);
      }
    }
  }

  private queueCell(rowId: string, change: CellChange): void {
    const key = cellKey(rowId, changedColumn(change));
    const seq = ++this.seq;
    this.edit(({ cells }) => {
      // Set again at the end, so that a retry keeps the order of typing.
      cells.delete(key);
      cells.set(key, { seq, rowId, change, status: SAVING });
    });
    this.watch(seq);
    this.enqueue(() => this.sendCell(key, seq));
  }

  /** Counted from the typing, not from the sending: someone is waiting since then. */
  private watch(seq: number): void {
    setTimeout(() => this.markWaiting(seq, { state: "saving", slow: true }), SLOW_MS);
    setTimeout(() => this.markWaiting(seq, FAILED), GIVE_UP_MS);
  }

  private markWaiting(seq: number, status: EntryStatus): void {
    for (const [key, entry] of this.overlay.cells) {
      if (entry.seq === seq && entry.status.state === "saving") {
        this.edit(({ cells }) => cells.set(key, { ...entry, status }));
      }
    }
    for (const [id, entry] of this.overlay.rows) {
      if (entry.seq !== seq || entry.status.state !== "saving") continue;
      // A row being deleted is brought back by its own request, not here.
      if (entry.kind === "delete" && status.state === "failed") continue;
      this.edit(({ rows }) => rows.set(id, { ...entry, status }));
    }
  }

  private async sendAdd(entry: AddEntry, quiet: boolean): Promise<SendResult> {
    // Deleted again before it was sent.
    if (this.overlay.rows.get(entry.row.id)?.seq !== entry.seq) return NO_ANSWER;
    const result = await this.ask(
      () => this.sender.addRow(entry.row),
      (late) => this.settleLateAdd(entry, late),
    );
    this.settleAdd(entry, result, quiet);
    return result;
  }

  private settleAdd(entry: AddEntry, result: SendResult, quiet: boolean): void {
    const { id } = entry.row;
    const current = this.overlay.rows.get(id);
    const own = current?.seq === entry.seq;
    if (!result.ok && result.reason !== "failed") {
      if (!own) return;
      this.dropRow(id);
      if (!quiet) this.sender.onRefused(result.message);
      return;
    }
    const answered: AddEntry = {
      ...entry,
      status: result.ok ? { state: "saved", version: result.version } : FAILED,
    };
    if (own) {
      this.edit(({ rows }) => rows.set(id, answered));
    } else if (current?.kind === "delete" && current.added?.seq === entry.seq) {
      this.edit(({ rows }) => rows.set(id, { ...current, added: answered }));
    }
  }

  private settleLateAdd(entry: AddEntry, result: SendResult): void {
    const { id } = entry.row;
    const own = this.overlay.rows.get(id)?.seq === entry.seq;
    this.settleAdd(entry, result, false);
    if (!result.ok) return;
    if (own) {
      this.resendCells(id);
    } else if (this.deleted.has(id)) {
      // Created on the server only after it was deleted here.
      this.enqueue(async () => {
        await this.ask(() => this.sender.deleteRow(id), () => {});
      });
    }
  }

  private async sendCell(key: string, seq: number): Promise<void> {
    const entry = this.overlay.cells.get(key);
    // Typed over, or dropped with its row.
    if (entry?.seq !== seq) return;
    const row = this.overlay.rows.get(entry.rowId);
    if (unconfirmed(row?.kind === "delete" ? row.added : row)) {
      this.settleCell(key, entry, NO_ANSWER);
      return;
    }
    const settle = (result: SendResult) => this.settleCell(key, entry, result);
    settle(await this.ask(() => this.sender.saveCell(entry.rowId, entry.change), settle));
  }

  private settleCell(key: string, sent: CellEntry, result: SendResult): void {
    const own = this.overlay.cells.get(key)?.seq === sent.seq;
    if (own) {
      if (!result.ok && result.reason === "gone") this.dropRow(sent.rowId);
      else {
        this.edit(({ cells }) => {
          if (result.ok) {
            cells.set(key, { ...sent, status: { state: "saved", version: result.version } });
          } else if (result.reason === "failed") cells.set(key, { ...sent, status: FAILED });
          else cells.delete(key);
        });
      }
      if (!result.ok && result.reason !== "failed") this.sender.onRefused(result.message);
    }
    if (result.ok) this.confirm(key, sent, result.version);
  }

  /**
   * A request that was given up may reach the server after a newer one for the
   * same cell. The versions tell; the newer text is then written again.
   */
  private confirm(key: string, { seq, change, rowId }: CellEntry, version: number): void {
    const before = this.confirmed.get(key);
    const top = Math.max(version, before?.top ?? 0);
    const newest = before && before.seq > seq ? { ...before, top } : { seq, change, version, top };
    this.confirmed.set(key, newest);
    if (newest.version === top || this.deleted.has(rowId)) return;
    // Something newer still on its way writes over it anyway.
    const current = this.overlay.cells.get(key);
    if (!current || current.status.state === "saved") this.queueCell(rowId, newest.change);
  }

  private async sendDelete(rowId: string): Promise<boolean> {
    const result = await this.ask(
      () => this.sender.deleteRow(rowId),
      () => {},
    );
    const entry = this.overlay.rows.get(rowId);
    const added = entry?.kind === "delete" ? entry.added : undefined;
    if (result.ok) {
      this.dropRow(rowId);
      this.deleted.add(rowId);
      const status: EntryStatus = { state: "saved", version: result.version };
      this.edit(({ rows }) => rows.set(rowId, { seq: ++this.seq, kind: "delete", status }));
      return true;
    }
    if (result.reason === "gone") {
      this.dropRow(rowId);
      // Never created: it is gone as asked.
      if (unconfirmed(added)) {
        this.deleted.add(rowId);
        return true;
      }
    } else {
      this.edit(({ rows }) => {
        if (!added) rows.delete(rowId);
        else rows.set(rowId, added.status.state === "saving" ? { ...added, status: FAILED } : added);
      });
    }
    this.sender.onRefused(result.message);
    return false;
  }

  /** `late` gets the answer that comes after this gave up waiting. */
  private async ask(
    send: () => Promise<SendResult>,
    late: (result: SendResult) => void,
  ): Promise<SendResult> {
    const result = await answerInTime(send, (value) => {
      late(value);
      if (!this.running) this.sender.onIdle();
    });
    if (result) return result;
    this.sender.onStuck();
    return NO_ANSWER;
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
