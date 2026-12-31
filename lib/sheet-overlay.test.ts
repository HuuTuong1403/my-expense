import { describe, expect, it } from "vitest";
import {
  EMPTY_OVERLAY,
  applyChange,
  applyOverlay,
  arrivedRows,
  cellKey,
  lostRows,
  newerView,
  pruneOverlay,
  type AddEntry,
  type CellEntry,
  type Overlay,
  type RowEntry,
} from "@/lib/sheet-overlay";
import type { GroupRowClient, GroupSheet, GroupView } from "@/types";

const row = (id: string, extra: Partial<GroupRowClient> = {}): GroupRowClient => ({
  id,
  date: "2026-12-26",
  payer: "a",
  what: "",
  amount: 100,
  shares: {},
  ...extra,
});
const cell = (rowId: string, amount: number, status: CellEntry["status"]): Overlay["cells"] =>
  new Map([
    [cellKey(rowId, "amount"), { seq: 1, rowId, change: { field: "amount", value: amount }, status }],
  ]);
const rowsOf = (id: string, entry: RowEntry): Overlay["rows"] => new Map([[id, entry]]);
const saving = { state: "saving" } as const;
const failed = { state: "failed" } as const;
const saved = (version: number) => ({ state: "saved", version }) as const;

describe("applyChange", () => {
  it("sets one cell and clears a typed share", () => {
    expect(applyChange(row("1"), { field: "what", value: "Vé" }).what).toBe("Vé");
    const typed = applyChange(row("1"), { field: "share", memberId: "b", value: 0 });
    expect(typed.shares).toEqual({ b: 0 });
    expect(applyChange(typed, { field: "share", memberId: "b", value: null }).shares).toEqual({});
  });
});

describe("applyOverlay", () => {
  const server = [row("1"), row("3")];

  it("returns the very same rows when nothing is waiting", () => {
    expect(applyOverlay(server, 5, EMPTY_OVERLAY)).toBe(server);
  });

  it("shows unsaved and just saved cells over the server's, other rows untouched", () => {
    for (const status of [saving, failed, saved(6)]) {
      const shown = applyOverlay(server, 5, { rows: new Map(), cells: cell("1", 7, status) });
      expect(shown[0].amount).toBe(7);
      expect(shown[1]).toBe(server[1]);
    }
  });

  it("lets the server win once its view includes the save", () => {
    const overlay = { rows: new Map(), cells: cell("1", 7, saved(5)) };
    expect(applyOverlay(server, 5, overlay)[0].amount).toBe(100);
  });

  it("puts a new or restored row at its place by id, with its cells", () => {
    const overlay: Overlay = {
      rows: rowsOf("2", { seq: 1, kind: "add", row: row("2"), status: saving }),
      cells: cell("2", 9, saving),
    };
    const shown = applyOverlay(server, 5, overlay);
    expect(shown.map((item) => item.id)).toEqual(["1", "2", "3"]);
    expect(shown[1].amount).toBe(9);
    // Already there: the server's content counts.
    expect(applyOverlay([row("2", { what: "x" })], 5, overlay)[0].what).toBe("x");
  });

  it("hides a deleted row until the server no longer sends it", () => {
    const gone = (status: RowEntry["status"]): Overlay => ({
      rows: rowsOf("1", { seq: 1, kind: "delete", status }),
      cells: new Map(),
    });
    expect(applyOverlay(server, 5, gone(saving)).map((item) => item.id)).toEqual(["3"]);
    expect(applyOverlay(server, 5, gone(saved(6))).map((item) => item.id)).toEqual(["3"]);
  });

  it("ignores cells of a row that is not there", () => {
    const overlay = { rows: new Map(), cells: cell("9", 7, saving) };
    expect(applyOverlay(server, 5, overlay)).toEqual(server);
  });
});

describe("pruneOverlay", () => {
  it("keeps what the view does not include yet", () => {
    const overlay = { rows: new Map(), cells: cell("1", 7, saved(6)) };
    expect(pruneOverlay(overlay, 5, ["1"])).toBe(overlay);
    expect(pruneOverlay(overlay, 6, ["1"]).cells.size).toBe(0);
  });

  it("forgets cells of a row someone deleted, but not those of a new row", () => {
    for (const status of [failed, saving]) {
      const cells = cell("2", 7, status);
      expect(pruneOverlay({ rows: new Map(), cells }, 5, ["1"]).cells.size).toBe(0);
      const rows = rowsOf("2", { seq: 1, kind: "add", row: row("2"), status: failed });
      expect(pruneOverlay({ rows, cells }, 5, ["1"]).cells.size).toBe(1);
    }
  });
});

describe("a row created here that the arrived data has", () => {
  const add = (status: RowEntry["status"], since?: number) =>
    rowsOf("2", { seq: 1, kind: "add", row: row("2"), status, since });

  it("counts as created, also without an answer", () => {
    for (const status of [failed, saving]) {
      const overlay = { rows: add(status), cells: cell("2", 7, failed) };
      expect(arrivedRows(overlay, 5, ["1", "2"])).toEqual(["2"]);
      const next = pruneOverlay(overlay, 5, ["1", "2"]);
      expect(next.rows.size).toBe(0);
      expect(next.cells).toEqual(overlay.cells);
      expect(arrivedRows(overlay, 5, ["1"])).toEqual([]);
    }
  });

  it("is not taken for the row as it was before it was deleted", () => {
    const overlay = { rows: add(saving, 6), cells: new Map() };
    expect(arrivedRows(overlay, 5, ["2"])).toEqual([]);
    expect(pruneOverlay(overlay, 5, ["2"])).toBe(overlay);
    expect(arrivedRows(overlay, 7, ["2"])).toEqual(["2"]);
  });

  it("is an ordinary row for a delete on its way", () => {
    const added: AddEntry = { seq: 1, kind: "add", row: row("2"), status: failed };
    const rows = rowsOf("2", { seq: 2, kind: "delete", status: saving, added });
    const next = pruneOverlay({ rows, cells: new Map() }, 5, ["2"]);
    expect(next.rows.get("2")).toEqual({ seq: 2, kind: "delete", status: saving });
  });
});

describe("lostRows", () => {
  it("names each row once whose typed cells have nowhere to go", () => {
    const cells = new Map([...cell("2", 7, failed), ...cell("3", 7, saving), ...cell("4", 7, saved(5))]);
    cells.set(cellKey("2", "what"), {
      seq: 2,
      rowId: "2",
      change: { field: "what", value: "x" },
      status: failed,
    });
    expect(lostRows({ rows: new Map(), cells }, 5, ["1"])).toEqual(["2", "3"]);
    // Deleted here, or not created yet.
    const own = rowsOf("2", { seq: 3, kind: "delete", status: saving });
    expect(lostRows({ rows: own, cells: cell("2", 7, failed) }, 5, ["1"])).toEqual([]);
    const fresh = rowsOf("2", { seq: 3, kind: "add", row: row("2"), status: failed });
    expect(lostRows({ rows: fresh, cells: cell("2", 7, failed) }, 5, ["1"])).toEqual([]);
  });
});

describe("newerView", () => {
  const view = (version: number, id = "g") =>
    ({ state: "sheet", sheet: { id, version } as GroupSheet }) satisfies GroupView;

  it("never goes back to an older sheet", () => {
    const five = view(5);
    expect(newerView(five, view(4))).toBe(five);
    const again = view(5);
    expect(newerView(five, again)).toBe(again);
    expect(newerView(undefined, five)).toBe(five);
  });

  it("takes any other state or group", () => {
    const gone: GroupView = { state: "gone" };
    expect(newerView(view(5), gone)).toBe(gone);
    expect(newerView(gone, view(1))).toEqual(view(1));
    expect(newerView(view(5), view(1, "h"))).toEqual(view(1, "h"));
  });
});
