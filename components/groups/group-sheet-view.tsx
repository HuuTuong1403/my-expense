"use client";

import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SaveStatus } from "@/components/groups/save-status";
import { SettlementList } from "@/components/groups/settlement-list";
import { DateEditor, PayerEditor, TextEditor } from "@/components/groups/sheet-cell-editor";
import { SheetKeypad } from "@/components/groups/sheet-keypad";
import { cellTitle, payerName } from "@/components/groups/sheet-layout";
import { SheetTable } from "@/components/groups/sheet-table";
import { useSheetWrites } from "@/components/groups/use-group-sheet";
import { findCell, useRevealCell } from "@/components/groups/use-reveal-cell";
import { useSheetEditing } from "@/components/groups/use-sheet-editing";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWideScreen } from "@/hooks/use-wide-screen";
import { formatAmountText } from "@/lib/amount-expression";
import { shortDate } from "@/lib/debt";
import type { GroupRef } from "@/lib/group-access";
import { groupTotals, splitRow, type Fund } from "@/lib/group-split";
import type { KeypadKey } from "@/lib/keypad";
import { moneyHint, pressCellKey } from "@/lib/sheet-cells";
import {
  isMoneyColumn,
  shareMember,
  sheetColumns,
  type CellAt,
} from "@/lib/sheet-navigation";
import type { GroupSheet } from "@/types";

interface GroupSheetViewProps {
  /** As `useGroupSheet` returns it, with the changes made here on top. */
  sheet: GroupSheet;
  groupRef: GroupRef;
  /** Where the other people are; `at` is null for someone who only watches. */
  others: { memberId: string; at: CellAt | null }[];
  /** Must keep its identity between renders. */
  onActiveCell?: (at: CellAt | null) => void;
}

/** The sheet of a group: the table people type into, its totals and who pays whom. */
export function GroupSheetView({ sheet, groupRef, others, onActiveCell }: GroupSheetViewProps) {
  const wide = useWideScreen();
  const { addRow, saveCell, deleteRow, unsaved, slow, retry } = useSheetWrites(groupRef);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // The row stays while the dialog is closing.
  const [deleting, setDeleting] = useState({ open: false, rowId: "" });

  const { members, rows, fundEnabled, fundPerPerson } = sheet;
  const memberIds = useMemo(() => members.map((member) => member.id), [members]);
  const columns = useMemo(() => sheetColumns(memberIds, wide), [memberIds, wide]);
  const fund = useMemo<Fund>(
    () => ({ enabled: fundEnabled, perPerson: fundPerPerson }),
    [fundEnabled, fundPerPerson],
  );
  const totals = useMemo(() => groupTotals(rows, memberIds, fund), [rows, memberIds, fund]);

  const editable = sheet.role !== "reader";
  const { editing, row, ...edit } = useSheetEditing({
    rows,
    columns,
    editable,
    compact: !wide,
    unsaved,
    addRow,
    saveCell,
    retry,
    onActiveCell,
  });
  useRevealCell(scrollerRef, panelRef, editing?.at, !wide);

  function focusCell(at: CellAt) {
    findCell(scrollerRef.current, at)?.querySelector("button")?.focus({ preventScroll: true });
  }

  function removeRow(rowId: string) {
    const index = rows.findIndex((item) => item.id === rowId);
    const neighbour = rows[index + 1] ?? rows[index - 1];
    edit.finish();
    flushSync(() => void deleteRow(rowId));
    // The pressed button is gone with its row: the keyboard goes on from the next one.
    if (neighbour) focusCell({ rowId: neighbour.id, column: columns[0] });
  }

  function press(key: KeypadKey) {
    if (!editing) return;
    const input = scrollerRef.current?.querySelector<HTMLInputElement>("td input");
    const { draft } = editing;
    const all =
      draft !== "" && input?.selectionStart === 0 && input.selectionEnd === draft.length;
    const operator = "+−×÷".includes(key);
    edit.type(pressCellKey(all && !operator ? "" : draft, key));
    // A selected number is replaced by the first digit; after that the cursor is at the end.
    if (all) input?.setSelectionRange(draft.length, draft.length);
  }

  let editor: React.ReactNode;
  let panel: React.ReactNode;
  if (editing && row) {
    const { at, draft } = editing;
    const index = rows.indexOf(row);
    const title = cellTitle(at.column, members, index);
    const shared = {
      label: title,
      onKeyDown: (event: React.KeyboardEvent) => edit.onKeyDown(event, focusCell),
      onLeave: edit.finish,
    };
    const money = isMoneyColumn(at.column);
    const memberId = shareMember(at.column);
    let hint = "";
    if (at.column === "payer") {
      hint = payerName(row.payer, members) ?? "Chưa chọn";
      editor = (
        <PayerEditor
          {...shared}
          opened={editing.pressed}
          onClosed={edit.settle}
          value={row.payer}
          members={members}
          fundEnabled={fundEnabled}
          onPick={(value) => edit.pick({ field: "payer", value })}
        />
      );
    } else if (at.column === "date") {
      hint = shortDate(row.date, sheet.today);
      editor = (
        <DateEditor
          {...shared}
          opened={editing.pressed}
          onClosed={edit.settle}
          value={row.date}
          text={hint}
          onPick={(value) => edit.pick({ field: "date", value })}
        />
      );
    } else {
      const automatic = memberId ? splitRow(row, memberIds).parts[memberId] : 0;
      if (money) hint = moneyHint(row, at.column, draft, memberIds);
      editor = (
        <TextEditor
          {...shared}
          value={draft}
          onChange={edit.type}
          money={money}
          compact={!wide}
          // An empty cell is split automatically, and shows how much that is.
          placeholder={automatic > 0 ? formatAmountText(automatic) : undefined}
        />
      );
    }
    // The text cell has the system keyboard in that place.
    if (!wide && at.column !== "what") {
      panel = (
        <SheetKeypad
          ref={panelRef}
          title={title}
          hint={hint}
          onPress={money ? press : undefined}
          onNext={() => edit.move("next")}
          onDone={edit.finish}
        />
      );
    }
  }

  const table = (
    <>
      <SheetTable
        sheet={sheet}
        columns={columns}
        memberIds={memberIds}
        fund={fund}
        totals={totals}
        wide={wide}
        editable={editable}
        unsaved={unsaved}
        slow={slow}
        others={others}
        editingAt={editing?.at}
        editor={editor}
        showTotals={wide || !editing}
        scrollerRef={scrollerRef}
        onEdit={edit.open}
        onAdd={() => edit.insertRow()}
        onDelete={(rowId, ask) => {
          if (!ask) return removeRow(rowId);
          edit.finish();
          setDeleting({ open: true, rowId });
        }}
        onRetry={retry}
      />
      <div>
        <SaveStatus unsaved={unsaved} slow={slow} />
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs leading-4 font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-1.5 rounded-full bg-warning" />
            Số nhập tay
          </span>
          <span>Cần bù thêm: số âm là được nhận lại</span>
        </p>
      </div>
    </>
  );
  const settlement = (
    <SettlementList totals={totals} members={members} fund={fund} compact={!wide} />
  );
  const deletingIndex = rows.findIndex((item) => item.id === deleting.rowId);
  const deletingRow = rows[deletingIndex];

  return (
    <>
      {wide ? (
        <div className="grid grid-cols-1 gap-4">
          {table}
          {settlement}
        </div>
      ) : (
        <Tabs defaultValue="sheet" className="gap-3">
          <TabsList className="w-full">
            <TabsTrigger value="sheet">Bảng chi</TabsTrigger>
            <TabsTrigger value="settlement">Ai trả ai</TabsTrigger>
          </TabsList>
          <TabsContent value="sheet" className="grid grid-cols-1 gap-3">
            {table}
          </TabsContent>
          <TabsContent value="settlement">
            <SaveStatus unsaved={unsaved} slow={slow} />
            {settlement}
          </TabsContent>
        </Tabs>
      )}
      {panel}
      <ConfirmDialog
        open={editable && deleting.open && deletingRow !== undefined}
        onOpenChange={(open) => setDeleting((current) => ({ ...current, open }))}
        title={`Xóa dòng ${deletingIndex + 1}?`}
        description={[
          deletingRow?.what || "Chưa ghi mục",
          `${formatAmountText(deletingRow?.amount ?? 0)} ₫`,
        ].join(" · ")}
        confirmLabel="Xóa dòng"
        destructive
        onConfirm={() => removeRow(deleting.rowId)}
      />
    </>
  );
}
