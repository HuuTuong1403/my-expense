import { describe, expect, it } from "vitest";
import { cellKey } from "@/lib/sheet-overlay";
import { SheetWriter, type SendResult } from "@/lib/sheet-writer";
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
  });
  const flush = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  const answer = async (result: SendResult) => {
    waiting.shift()?.(result);
    await flush();
  };
  const state = (key: string) => writer.getOverlay().cells.get(key)?.status.state;
  return { writer, calls, messages, answer, flush, state, idle: () => idle };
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
    });
    writer.saveCell("1", amount(1));
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(writer.getOverlay().cells.get(KEY)?.status.state).toBe("failed");
  });
});
