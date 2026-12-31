import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ROW_GONE } from "@/lib/group-form";
import { cellKey } from "@/lib/sheet-overlay";
import type { SendResult } from "@/lib/sheet-sender";
import { SheetWriter } from "@/lib/sheet-writer";
import type { GroupRowClient } from "@/types";

const row = (id: string, extra: Partial<GroupRowClient> = {}): GroupRowClient => ({
  id,
  date: "2026-12-31",
  payer: "a",
  what: "",
  amount: 0,
  shares: {},
  ...extra,
});
const amount = (value: number) => ({ field: "amount", value }) as const;
const what = (value: string) => ({ field: "what", value }) as const;
const KEY = cellKey("1", "amount");
const lost: SendResult = { ok: false, reason: "failed", message: "Không kết nối được" };
const refused = (reason: "refused" | "gone"): SendResult => ({ ok: false, reason, message: reason });

/** A server whose answers the test gives one by one. */
function setup() {
  const calls: string[] = [];
  const waiting: ((result: SendResult) => void)[] = [];
  const messages: string[] = [];
  let idle = 0;
  let stuck = 0;
  const send = (name: string) =>
    new Promise<SendResult>((resolve) => {
      calls.push(name);
      waiting.push(resolve);
    });
  const writer = new SheetWriter({
    addRow: (item) => send(`add ${item.id}`),
    saveCell: (rowId, change) =>
      send(`${rowId} ${change.field} ${"value" in change ? change.value : ""}`),
    deleteRow: (rowId) => send(`delete ${rowId}`),
    onRefused: (message) => messages.push(message),
    onIdle: () => (idle += 1),
    onStuck: () => (stuck += 1),
  });
  const flush = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  const answer = async (result: SendResult) => {
    waiting.shift()?.(result);
    await flush();
  };
  const state = (key: string) => writer.getOverlay().cells.get(key)?.status.state;
  return { writer, calls, messages, answer, flush, state, idle: () => idle, stuck: () => stuck, waiting };
}
const ok = (version: number): SendResult => ({ ok: true, version });

describe("SheetWriter", () => {
  it("creates a row before its cells and sends one thing at a time", async () => {
    const { writer, calls, answer, flush } = setup();
    void writer.addRow(row("1"));
    writer.saveCell("1", what("Ăn sáng"));
    writer.saveCell("1", amount(5));
    await flush();
    expect(calls).toEqual(["add 1"]);
    await answer(ok(1));
    await answer(ok(2));
    expect(calls).toEqual(["add 1", "1 what Ăn sáng", "1 amount 5"]);
  });

  it("keeps two saves of one cell in order, the last one wins", async () => {
    const { writer, calls, answer, flush, state } = setup();
    writer.saveCell("1", amount(1));
    await flush();
    writer.saveCell("1", amount(2));
    writer.saveCell("1", amount(3));
    await answer(ok(1));
    // 2 was replaced before it was sent, and the answer for 1 says nothing about 3.
    expect(calls).toEqual(["1 amount 1", "1 amount 3"]);
    expect(state(KEY)).toBe("saving");
    await answer(ok(2));
    expect(writer.getOverlay().cells.get(KEY)?.status).toEqual({ state: "saved", version: 2 });
  });

  it("keeps the text of a lost save and sends it again on retry", async () => {
    const { writer, calls, answer, flush, state, messages } = setup();
    writer.saveCell("1", amount(1));
    await flush();
    await answer(lost);
    expect(state(KEY)).toBe("failed");
    expect(messages).toEqual([]);
    writer.retry(KEY);
    await flush();
    expect(state(KEY)).toBe("saving");
    await answer(ok(4));
    expect(calls).toHaveLength(2);
    expect(state(KEY)).toBe("saved");
  });

  it("does not send cells of a row that could not be created, and retries the row first", async () => {
    const { writer, calls, answer, flush, state } = setup();
    void writer.addRow(row("1"));
    writer.saveCell("1", amount(1));
    writer.saveCell("1", what("x"));
    await flush();
    await answer(lost);
    expect(calls).toEqual(["add 1"]);
    expect(state(KEY)).toBe("failed");
    writer.retry(KEY);
    await flush();
    await answer(ok(1));
    await answer(ok(2));
    await answer(ok(3));
    expect(calls).toEqual(["add 1", "add 1", "1 amount 1", "1 what x"]);
    expect(state(cellKey("1", "what"))).toBe("saved");
  });

  it("creates the row again when another cell of it is typed", async () => {
    const { writer, calls, answer, flush } = setup();
    void writer.addRow(row("1"));
    await flush();
    await answer(lost);
    writer.saveCell("1", amount(1));
    await flush();
    await answer(ok(1));
    expect(calls).toEqual(["add 1", "add 1", "1 amount 1"]);
  });

  it("retries everything of a row by its id", async () => {
    const { writer, calls, answer, flush } = setup();
    writer.saveCell("1", amount(1));
    writer.saveCell("1", what("x"));
    writer.saveCell("2", amount(2));
    await flush();
    for (let i = 0; i < 3; i++) await answer(lost);
    writer.retry("1");
    await flush();
    await answer(ok(1));
    await answer(ok(2));
    expect(calls.slice(3)).toEqual(["1 amount 1", "1 what x"]);
  });

  it("drops a refused cell and says why", async () => {
    const { writer, answer, flush, messages, idle } = setup();
    writer.saveCell("1", amount(1));
    await flush();
    await answer(refused("refused"));
    expect(writer.getOverlay().cells.size).toBe(0);
    expect(messages).toEqual(["refused"]);
    expect(idle()).toBe(1);
  });

  it("drops every cell of a row that is gone", async () => {
    const { writer, answer, flush, messages, calls } = setup();
    writer.saveCell("1", amount(1));
    writer.saveCell("1", what("x"));
    await flush();
    await answer(refused("gone"));
    expect(writer.getOverlay().cells.size).toBe(0);
    expect(calls).toHaveLength(1);
    expect(messages).toEqual(["gone"]);
  });

  it("drops a row that may not be created, with its cells", async () => {
    const { writer, answer, flush, calls } = setup();
    const added = writer.addRow(row("1"));
    writer.saveCell("1", amount(1));
    await flush();
    await answer(refused("refused"));
    expect(await added).toEqual(refused("refused"));
    expect(writer.getOverlay()).toEqual({ rows: new Map(), cells: new Map() });
    expect(calls).toEqual(["add 1"]);
  });

  it("deletes after the row's own saves, and undo creates it again", async () => {
    const { writer, calls, answer, flush } = setup();
    writer.saveCell("1", amount(1));
    const deleted = writer.deleteRow("1");
    expect(writer.getOverlay().rows.get("1")?.kind).toBe("delete");
    await flush();
    await answer(ok(1));
    await answer(ok(2));
    expect(await deleted).toBe(true);
    expect(writer.getOverlay().cells.size).toBe(0);
    void writer.addRow(row("1", { amount: 1 }));
    await flush();
    await answer(ok(3));
    expect(calls).toEqual(["1 amount 1", "delete 1", "add 1"]);
    expect(writer.getOverlay().rows.get("1")).toMatchObject({ kind: "add", status: ok3 });
  });
  const ok3 = { state: "saved", version: 3 };

  it("brings the row back when deleting fails", async () => {
    const { writer, answer, flush, messages } = setup();
    const deleted = writer.deleteRow("1");
    await flush();
    await answer(lost);
    expect(await deleted).toBe(false);
    expect(writer.getOverlay().rows.size).toBe(0);
    expect(messages).toEqual(["Không kết nối được"]);
  });

  it("keeps an unsaved new row unsaved when deleting it fails", async () => {
    const { writer, answer, flush } = setup();
    void writer.addRow(row("1"));
    await flush();
    await answer(lost);
    void writer.deleteRow("1");
    await flush();
    await answer(lost);
    expect(writer.getOverlay().rows.get("1")).toMatchObject({
      kind: "add",
      status: { state: "failed" },
    });
  });

  it("deletes a row the server never got without complaint", async () => {
    const { writer, answer, flush, messages, calls } = setup();
    void writer.addRow(row("1"));
    await flush();
    await answer(lost);
    const deleted = writer.deleteRow("1");
    await flush();
    await answer(refused("gone"));
    expect(await deleted).toBe(true);
    expect(calls).toEqual(["add 1", "delete 1"]);
    expect(messages).toEqual([]);
    expect(writer.getOverlay().rows.size).toBe(0);
  });

  it("asks for fresh data once, when everything is sent", async () => {
    const { writer, answer, flush, idle } = setup();
    writer.saveCell("1", amount(1));
    writer.saveCell("2", amount(1));
    await flush();
    await answer(ok(1));
    expect(idle()).toBe(0);
    await answer(ok(2));
    expect(idle()).toBe(1);
  });

  it("counts an exception as a lost request", async () => {
    const writer = new SheetWriter({
      addRow: () => Promise.reject(new Error("offline")),
      saveCell: () => Promise.reject(new Error("offline")),
      deleteRow: () => Promise.reject(new Error("offline")),
      onRefused: () => {},
      onIdle: () => {},
      onStuck: () => {},
    });
    writer.saveCell("1", amount(1));
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(writer.getOverlay().cells.get(KEY)?.status.state).toBe("failed");
  });

  it("says so when a row with unsaved text was deleted elsewhere", async () => {
    const { writer, answer, flush, messages } = setup();
    writer.saveCell("1", amount(1));
    writer.saveCell("1", what("x"));
    await flush();
    await answer(lost);
    await answer(lost);
    writer.prune(5, ["2"]);
    expect(messages).toEqual([ROW_GONE]);
    expect(writer.getOverlay().cells.size).toBe(0);
    writer.prune(6, ["2"]);
    expect(messages).toHaveLength(1);
  });

  it("says it once when the answer comes after the news", async () => {
    const { writer, answer, flush, messages, calls } = setup();
    writer.saveCell("1", amount(1));
    writer.saveCell("1", what("x"));
    await flush();
    writer.prune(5, []);
    await answer(refused("gone"));
    expect(messages).toEqual([ROW_GONE]);
    expect(calls).toHaveLength(1);
  });

  it("takes a new row for created when it arrives, and sends its waiting cells", async () => {
    const { writer, calls, answer, flush, state, messages } = setup();
    void writer.addRow(row("1"));
    writer.saveCell("1", amount(1));
    await flush();
    await answer(lost);
    expect(state(KEY)).toBe("failed");
    writer.prune(5, ["1"]);
    await flush();
    expect(writer.getOverlay().rows.size).toBe(0);
    expect(calls).toEqual(["add 1", "1 amount 1"]);
    await answer(ok(6));
    expect(state(KEY)).toBe("saved");
    // Deleted by someone else afterwards: nothing brings it back.
    writer.prune(7, []);
    writer.retry("1");
    writer.saveCell("1", amount(2));
    await flush();
    await answer(refused("gone"));
    expect(calls).toEqual(["add 1", "1 amount 1", "1 amount 2"]);
    expect(messages).toEqual(["gone"]);
    expect(writer.getOverlay()).toEqual({ rows: new Map(), cells: new Map() });
  });

  it("says so when such a row is deleted before its cells got through", async () => {
    const { writer, calls, answer, flush, messages } = setup();
    void writer.addRow(row("1"));
    writer.saveCell("1", amount(1));
    await flush();
    await answer(lost);
    writer.prune(5, ["1"]);
    await flush();
    await answer(lost);
    writer.prune(6, []);
    writer.retry("1");
    await flush();
    expect(messages).toEqual([ROW_GONE]);
    expect(calls).toEqual(["add 1", "1 amount 1"]);
  });

  it("still sends an undo when data from before the delete arrives", async () => {
    const { writer, calls, answer, flush } = setup();
    void writer.deleteRow("1");
    await flush();
    await answer(ok(5));
    writer.saveCell("2", amount(1));
    void writer.addRow(row("1"));
    writer.prune(4, ["1", "2"]);
    await answer(ok(6));
    expect(calls).toEqual(["delete 1", "2 amount 1", "add 1"]);
  });

  it("stays quiet about a row deleted here", async () => {
    const { writer, answer, flush, messages } = setup();
    writer.saveCell("1", amount(1));
    await flush();
    await answer(lost);
    void writer.deleteRow("1");
    writer.prune(5, []);
    await flush();
    await answer(ok(6));
    writer.prune(6, []);
    expect(messages).toEqual([]);
  });

  it("discards what could not be sent once nobody may write", async () => {
    const { writer, answer, state, waiting, messages } = setup();
    expect(writer.discardFailed()).toBe(false);
    void writer.addRow(row("2"));
    writer.saveCell("2", what("Mới"));
    await answer(lost);
    writer.saveCell("1", amount(5));
    await answer(lost);
    writer.saveCell("1", what("đang gửi"));
    expect(state(KEY)).toBe("failed");

    expect(writer.discardFailed()).toBe(true);
    // Still on its way: the server's answer decides about it.
    expect([...writer.getOverlay().cells.keys()]).toEqual([cellKey("1", "what")]);
    expect(writer.getOverlay().rows.size).toBe(0);
    expect(writer.discardFailed()).toBe(false);
    await answer(refused("refused"));
    expect(writer.getOverlay().cells.size).toBe(0);
    expect(messages).toEqual(["refused"]);
    expect(waiting).toEqual([]);
  });
});

describe("a request that hangs", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const status = (writer: SheetWriter, key = KEY) => writer.getOverlay().cells.get(key)?.status;
  const WHAT = cellKey("1", "what");

  it("is marked slow, then failed, and lets the next one go", async () => {
    const { writer, calls, stuck } = setup();
    writer.saveCell("1", amount(1));
    writer.saveCell("1", what("x"));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(status(writer)).toEqual({ state: "saving" });
    await vi.advanceTimersByTimeAsync(1_500);
    expect(status(writer)).toEqual({ state: "saving", slow: true });
    // Not even sent, but waiting just as long.
    expect(status(writer, WHAT)).toEqual({ state: "saving", slow: true });
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(status(writer)).toEqual({ state: "failed" });
    expect(status(writer, WHAT)).toEqual({ state: "failed" });
    expect(stuck()).toBe(1);
    expect(calls).toEqual(["1 amount 1", "1 what x"]);
  });

  it("settles when the answer comes after all, and asks for fresh data", async () => {
    const { writer, answer, idle } = setup();
    writer.saveCell("1", amount(1));
    await vi.advanceTimersByTimeAsync(16_000);
    expect(status(writer)).toEqual({ state: "failed" });
    const before = idle();
    await answer(ok(4));
    expect(status(writer)).toEqual({ state: "saved", version: 4 });
    expect(idle()).toBe(before + 1);
  });

  it("does not touch newer text when it answers late", async () => {
    const { writer, answer, waiting, flush } = setup();
    writer.saveCell("1", amount(1));
    await vi.advanceTimersByTimeAsync(16_000);
    writer.saveCell("1", amount(2));
    await flush();
    await answer(refused("gone"));
    expect(writer.getOverlay().cells.get(KEY)).toMatchObject({
      change: amount(2),
      status: { state: "saving" },
    });
    expect(waiting).toHaveLength(1);
  });

  it("writes the newer text again when the old request reached the server after it", async () => {
    const { writer, calls, waiting, flush } = setup();
    writer.saveCell("1", amount(1));
    await vi.advanceTimersByTimeAsync(16_000);
    writer.saveCell("1", amount(2));
    await flush();
    waiting[1](ok(5));
    await flush();
    writer.prune(5, ["1"]);
    waiting[0](ok(6));
    await flush();
    expect(calls).toEqual(["1 amount 1", "1 amount 2", "1 amount 2"]);
    expect(writer.getOverlay().cells.get(KEY)?.change).toEqual(amount(2));
    waiting[2](ok(7));
    await flush();
    expect(status(writer)).toEqual({ state: "saved", version: 7 });
    expect(calls).toHaveLength(3);
  });

  it("leaves it at that when the old request reached the server first", async () => {
    const { writer, calls, waiting, flush } = setup();
    writer.saveCell("1", amount(1));
    await vi.advanceTimersByTimeAsync(16_000);
    writer.saveCell("1", amount(2));
    await flush();
    waiting[1](ok(6));
    await flush();
    waiting[0](ok(5));
    await flush();
    expect(calls).toHaveLength(2);
    expect(status(writer)).toEqual({ state: "saved", version: 6 });
  });

  it("sends the cells of a new row once its creation is confirmed late", async () => {
    const { writer, calls, waiting, flush } = setup();
    void writer.addRow(row("1"));
    writer.saveCell("1", amount(1));
    await vi.advanceTimersByTimeAsync(16_000);
    expect(calls).toEqual(["add 1"]);
    expect(status(writer)).toEqual({ state: "failed" });
    waiting[0](ok(2));
    await flush();
    expect(writer.getOverlay().rows.get("1")?.status).toEqual({ state: "saved", version: 2 });
    expect(calls).toEqual(["add 1", "1 amount 1"]);
  });

  it("deletes a row again that was created after it was deleted here", async () => {
    const { writer, calls, waiting, flush, messages } = setup();
    void writer.addRow(row("1"));
    await vi.advanceTimersByTimeAsync(16_000);
    const deleted = writer.deleteRow("1");
    await flush();
    waiting[1](refused("gone"));
    expect(await deleted).toBe(true);
    waiting[0](ok(3));
    await flush();
    expect(calls).toEqual(["add 1", "delete 1", "delete 1"]);
    expect(messages).toEqual([]);
  });

  it("brings the row back when deleting it hangs", async () => {
    const { writer, messages } = setup();
    const deleted = writer.deleteRow("1");
    await vi.advanceTimersByTimeAsync(16_000);
    expect(await deleted).toBe(false);
    expect(writer.getOverlay().rows.size).toBe(0);
    expect(messages).toHaveLength(1);
  });
});
