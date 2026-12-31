import { describe, expect, it } from "vitest";
import { moveCell, sheetColumns, type SheetColumn } from "@/lib/sheet-navigation";

const columns: SheetColumn[] = ["date", "what", "share:a"];
const rows = ["1", "2"];
const move = (rowId: string, column: SheetColumn, to: "next" | "previous" | "down") =>
  moveCell({ rowId, column }, to, rows, columns);

describe("moveCell", () => {
  it("goes to the next cell, then to the start of the next row", () => {
    expect(move("1", "date", "next")).toEqual({ rowId: "1", column: "what" });
    expect(move("1", "share:a", "next")).toEqual({ rowId: "2", column: "date" });
    expect(move("2", "share:a", "next")).toBeNull();
  });

  it("goes back and stays at the very first cell", () => {
    expect(move("1", "what", "previous")).toEqual({ rowId: "1", column: "date" });
    expect(move("2", "date", "previous")).toEqual({ rowId: "1", column: "share:a" });
    expect(move("1", "date", "previous")).toEqual({ rowId: "1", column: "date" });
  });

  it("goes down in the same column, past the last row is null", () => {
    expect(move("1", "what", "down")).toEqual({ rowId: "2", column: "what" });
    expect(move("2", "what", "down")).toBeNull();
  });

  it("stays put when the cell is no longer there", () => {
    expect(move("gone", "what", "down")).toEqual({ rowId: "gone", column: "what" });
    expect(move("1", "share:gone", "next")).toEqual({ rowId: "1", column: "share:gone" });
  });
});

describe("sheetColumns", () => {
  it("orders the columns for each layout", () => {
    expect(sheetColumns(["a"], true)).toEqual(["date", "payer", "what", "amount", "share:a"]);
    expect(sheetColumns(["a"], false)).toEqual(["what", "amount", "payer", "date", "share:a"]);
  });
});
