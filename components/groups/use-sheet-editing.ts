"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { NOT_SAVED, ROW_GONE } from "@/lib/group-form";
import type { CellChange } from "@/lib/group-rows";
import { cellChange, cellText, isSameValue } from "@/lib/sheet-cells";
import {
  isMoneyColumn,
  moveCell,
  type CellAt,
  type Move,
  type SheetColumn,
} from "@/lib/sheet-navigation";
import { cellKey } from "@/lib/sheet-overlay";
import type { GroupRowClient } from "@/types";

const MAX_ROWS = 500;

interface Editing {
  at: CellAt;
  /** The text when typing started; data arriving later does not touch the draft. */
  start: string;
  draft: string;
  /** Opened by pressing the cell, not by moving to it: its list or calendar shows at once. */
  pressed: boolean;
}

export interface SheetEditingOptions {
  rows: GroupRowClient[];
  columns: SheetColumn[];
  editable: boolean;
  /** Phone layout. */
  compact: boolean;
  unsaved: ReadonlySet<string>;
  addRow: () => string;
  saveCell: (rowId: string, change: CellChange) => void;
  retry: (key: string) => void;
  onActiveCell?: (at: CellAt | null) => void;
}

/** Which cell is being typed in, its text, and what the keys do. */
export function useSheetEditing(options: SheetEditingOptions) {
  const { rows, columns, editable, compact, unsaved, addRow, saveCell, retry, onActiveCell } =
    options;
  const [state, setState] = useState<Editing | null>(null);
  const [lost, setLost] = useState<{ message: string } | null>(null);

  const row = state ? rows.find((item) => item.id === state.at.rowId) : undefined;
  const editing = editable && row && state && columns.includes(state.at.column) ? state : null;
  if (state && !editing) {
    // Closed for good: the cell must not open again by itself if the row comes back.
    setState(null);
    if (editable && !row) setLost({ message: ROW_GONE });
    // Nobody may edit any more, or the person of this column was removed.
    else if (state.draft !== state.start) setLost({ message: NOT_SAVED });
  }
  useEffect(() => {
    if (lost) toast.error(lost.message, { id: lost.message });
  }, [lost]);

  const rowId = editing?.at.rowId;
  const column = editing?.at.column;
  useEffect(() => {
    if (!onActiveCell || !rowId || !column) return;
    onActiveCell({ rowId, column });
    return () => onActiveCell(null);
  }, [onActiveCell, rowId, column]);

  /** Sends the text of the cell when it is a real change. */
  function commit() {
    if (!editing || !row) return;
    const { at, draft, start } = editing;
    if (at.column !== "what" && !isMoneyColumn(at.column)) return;
    const change = cellChange(row, at.column, draft, start);
    const key = cellKey(at.rowId, at.column);
    if (change === "invalid") {
      toast.error("Số tiền không hợp lệ, đã giữ số cũ", { id: "invalid-amount" });
    } else if (change) {
      saveCell(at.rowId, change);
    } else if (unsaved.has(key)) {
      retry(key);
    }
  }

  /** A phone may end a hidden page without a word. The cell stays open, for coming back. */
  function commitHidden() {
    if (!editing || !row) return;
    const { at, draft, start } = editing;
    const change = cellChange(row, at.column, draft, start);
    if (draft === start || change === "invalid") return;
    if (change) saveCell(at.rowId, change);
    // Leaving the cell later must not send the same again.
    setState({ ...editing, start: draft });
  }

  // Going back or to another page takes the field away without a blur event.
  const latest = useRef({ commit, commitHidden });
  useLayoutEffect(() => {
    latest.current = { commit, commitHidden };
  });
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === "hidden") latest.current.commitHidden();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      latest.current.commit();
    };
  }, []);
  useLeaveWarning(editing !== null && editing.draft !== editing.start);

  function start(at: CellAt, pressed: boolean) {
    const target = rows.find((item) => item.id === at.rowId);
    // Not there yet when the row was only just added: an empty one.
    const text = target ? cellText(target, at.column) : "";
    setState({ at, start: text, draft: text, pressed });
  }

  function open(at: CellAt) {
    commit();
    start(at, true);
  }

  function finish() {
    commit();
    setState(null);
  }

  function insertRow(at?: SheetColumn) {
    commit();
    if (rows.length >= MAX_ROWS) {
      toast.error(`Tối đa ${MAX_ROWS} dòng mỗi nhóm`, { id: "full" });
      setState(null);
      return;
    }
    start({ rowId: addRow(), column: at ?? "what" }, false);
  }

  function move(to: Move) {
    if (!editing) return;
    const { at } = editing;
    const target = moveCell(at, to, rows.map((item) => item.id), columns);
    if (!target) {
      insertRow(to === "down" ? at.column : columns[0]);
    } else if (target.rowId !== at.rowId || target.column !== at.column) {
      commit();
      start(target, false);
    }
  }

  /** Closes without saving; the cell keeps the keyboard focus. */
  function cancel(focusCell: (at: CellAt) => void) {
    if (!editing) return;
    flushSync(() => setState(null));
    focusCell(editing.at);
  }

  /** A choice from a list or the calendar is saved at once. */
  function pick(change: CellChange) {
    if (!editing || !row) return;
    if (!isSameValue(row, change)) saveCell(row.id, change);
    else if (unsaved.has(cellKey(row.id, editing.at.column))) {
      retry(cellKey(row.id, editing.at.column));
    }
    if (compact && editing.pressed) setState(null);
  }

  /** Its list was closed: from now on the cell is like one that was moved to. */
  function settle() {
    setState((current) => current && { ...current, pressed: false });
  }

  function type(draft: string) {
    setState((current) => current && { ...current, draft });
  }

  function onKeyDown(event: React.KeyboardEvent, focusCell: (at: CellAt) => void) {
    // Vietnamese input methods use these keys to finish a word.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Tab") {
      event.preventDefault();
      move(event.shiftKey ? "previous" : "next");
    } else if (event.key === "Enter") {
      event.preventDefault();
      // On a phone the key says "next".
      move(compact && editing?.at.column === "what" ? "next" : "down");
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancel(focusCell);
    }
  }

  return {
    editing,
    row: editing ? row : undefined,
    open,
    finish,
    insertRow,
    move,
    pick,
    settle,
    type,
    onKeyDown,
  };
}

export type SheetEditing = ReturnType<typeof useSheetEditing>;
