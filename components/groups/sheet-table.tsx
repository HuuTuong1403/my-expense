"use client";

import { useMemo } from "react";
import { Plus } from "lucide-react";
import { SheetFooter } from "@/components/groups/sheet-footer";
import {
  ACTIONS_WIDTH,
  NUMBER_WIDTH,
  columnTitle,
  columnWidths,
  frozenOffset,
} from "@/components/groups/sheet-layout";
import { SheetRow } from "@/components/groups/sheet-row";
import type { OtherPerson } from "@/lib/group-live";
import type { Fund, GroupTotals } from "@/lib/group-split";
import { isMoneyColumn, type CellAt, type SheetColumn } from "@/lib/sheet-navigation";
import { rowOfKey } from "@/lib/sheet-overlay";
import { cn } from "@/lib/utils";
import type { GroupSheet } from "@/types";

interface SheetTableProps {
  sheet: GroupSheet;
  columns: SheetColumn[];
  memberIds: string[];
  fund: Fund;
  totals: GroupTotals;
  wide: boolean;
  editable: boolean;
  unsaved: ReadonlySet<string>;
  slow: ReadonlySet<string>;
  others: OtherPerson[];
  /** The cell being typed in, and its field. */
  editingAt?: CellAt;
  editor?: React.ReactNode;
  /** Hidden while typing on a phone. */
  showTotals: boolean;
  scrollerRef: React.Ref<HTMLDivElement>;
  onEdit: (at: CellAt) => void;
  onAdd: () => void;
  /** `ask`: pressed on the row number, which is easy to hit by accident. */
  onDelete: (rowId: string, ask: boolean) => void;
  onRetry: (rowId: string) => void;
}

/** The columns of each row; "row" stands for the row itself. */
function columnsByRow(keys: ReadonlySet<string>) {
  const byRow = new Map<string, string[]>();
  for (const key of keys) {
    const rowId = rowOfKey(key);
    byRow.set(rowId, [...(byRow.get(rowId) ?? []), key.slice(rowId.length + 1) || "row"]);
  }
  return byRow;
}

export function SheetTable({
  sheet,
  columns,
  memberIds,
  fund,
  totals,
  wide,
  editable,
  unsaved,
  slow,
  others,
  editingAt,
  editor,
  showTotals,
  scrollerRef,
  onEdit,
  onAdd,
  onDelete,
  onRetry,
}: SheetTableProps) {
  const { rows, members } = sheet;
  const hasActions = editable && wide;
  const columnCount = columns.length + 1 + (hasActions ? 1 : 0);
  const width = useMemo(() => columnWidths(sheet, totals, wide), [sheet, totals, wide]);
  const minWidth =
    NUMBER_WIDTH +
    columns.reduce((sum, column) => sum + width(column), 0) +
    (hasActions ? ACTIONS_WIDTH : 0);

  const unsavedByRow = useMemo(() => columnsByRow(unsaved), [unsaved]);
  const slowByRow = useMemo(() => columnsByRow(slow), [slow]);

  const othersByRow = useMemo(() => {
    const byRow = new Map<string, Map<SheetColumn, number>>();
    for (const { memberId, at } of others) {
      const position = memberIds.indexOf(memberId);
      if (!at || position < 0) continue;
      const inRow = byRow.get(at.rowId) ?? new Map<SheetColumn, number>();
      byRow.set(at.rowId, inRow.set(at.column, position));
    }
    return byRow;
  }, [others, memberIds]);

  // One listener for the whole table, instead of one for each of thousands of cells.
  function onClick(event: React.MouseEvent) {
    const button = (event.target as Element).closest<HTMLElement>("button[data-action]");
    const rowId = button?.closest<HTMLElement>("tr[data-row]")?.dataset.row;
    if (!button || !rowId) return;
    const column = button.closest<HTMLElement>("td[data-column]")?.dataset.column;
    const { action } = button.dataset;
    if (action === "edit" && column) onEdit({ rowId, column: column as SheetColumn });
    else if (action === "delete") onDelete(rowId, false);
    else if (action === "ask-delete") onDelete(rowId, true);
    else if (action === "retry") onRetry(rowId);
  }

  /**
   * Pressing another button must not take the focus first: the cell would close,
   * the table change its height, and the press land on a different cell.
   */
  function onMouseDown(event: React.MouseEvent) {
    const button = (event.target as Element).closest("button");
    if (editingAt && button && event.currentTarget.contains(button)) event.preventDefault();
  }

  return (
    <div
      ref={scrollerRef}
      role="region"
      aria-label="Bảng chi"
      tabIndex={editable ? undefined : 0}
      className={cn(
        "relative isolate overflow-auto rounded-xl border bg-card text-[0.8125rem] leading-[1.125rem] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        wide
          ? "max-h-[max(24rem,calc(100dvh-9rem))]"
          : "max-h-[max(18rem,calc(100dvh-13.5rem))]",
      )}
    >
      <table
        className="w-full table-fixed border-separate border-spacing-0"
        style={{ minWidth }}
        onClick={onClick}
        onMouseDown={onMouseDown}
      >
        <caption className="sr-only">Các khoản chi của nhóm {sheet.name}</caption>
        <colgroup>
          <col style={{ width: NUMBER_WIDTH }} />
          {columns.map((column) => (
            // "Mục" takes the room that is left over.
            <col key={column} style={column === "what" ? undefined : { width: width(column) }} />
          ))}
          {hasActions ? <col style={{ width: ACTIONS_WIDTH }} /> : null}
        </colgroup>
        <thead className="sticky top-0 z-20 text-muted-foreground">
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-10 h-10 border-r border-b bg-muted p-0 px-1 text-center font-medium"
            >
              {wide ? "STT" : <abbr title="Số thứ tự" className="no-underline">#</abbr>}
            </th>
            {columns.map((column) => {
              const left = frozenOffset(column, wide);
              const title = columnTitle(column, members, wide);
              return (
                <th
                  key={column}
                  scope="col"
                  title={title}
                  style={left === undefined ? undefined : { left }}
                  className={cn(
                    "h-10 border-r border-b bg-muted p-0 px-2.5 font-medium last:border-r-0",
                    left !== undefined && "sticky z-10",
                    isMoneyColumn(column) ? "text-right" : "text-left",
                  )}
                >
                  <span className="line-clamp-2 leading-4 break-words">{title}</span>
                </th>
              );
            })}
            {hasActions ? (
              <th scope="col" className="h-10 border-b bg-muted p-0">
                <span className="sr-only">Xóa</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const editingColumn = editingAt?.rowId === row.id ? editingAt.column : undefined;
            const stop = editingAt ? editingAt.rowId === row.id : index === 0;
            return (
              <SheetRow
                key={row.id}
                row={row}
                index={index}
                columns={columns}
                members={members}
                memberIds={memberIds}
                fund={fund}
                today={sheet.today}
                wide={wide}
                editable={editable}
                tabStop={stop ? (editingColumn ?? columns[0]) : undefined}
                unsaved={unsavedByRow.get(row.id)}
                slow={slowByRow.get(row.id)}
                others={othersByRow.get(row.id)}
                editingColumn={editingColumn}
                editor={editingColumn ? editor : undefined}
              />
            );
          })}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columnCount} className="border-b p-0 text-muted-foreground">
                <div className="sticky left-0 w-max max-w-full px-3 py-4">
                  Chưa có khoản chi nào.
                </div>
              </td>
            </tr>
          ) : null}
          {!editable && rows.length === 1 ? (
            // Room for the name below someone's cell, which the totals would hide.
            <tr aria-hidden>
              <td colSpan={columnCount} className="h-4 border-b p-0" />
            </tr>
          ) : null}
          {editable ? (
            <tr>
              <td colSpan={columnCount} className="p-0">
                <button
                  type="button"
                  className="sticky left-0 flex h-11 items-center gap-2 px-3.5 text-primary outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                  onClick={onAdd}
                >
                  <Plus aria-hidden className="size-4.5" />
                  Thêm dòng
                </button>
              </td>
            </tr>
          ) : null}
        </tbody>
        {showTotals ? (
          <SheetFooter
            totals={totals}
            members={members}
            fundEnabled={fund.enabled}
            wide={wide}
            hasActions={hasActions}
          />
        ) : null}
      </table>
    </div>
  );
}
