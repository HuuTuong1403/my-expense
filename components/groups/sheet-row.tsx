import { memo } from "react";
import { RotateCw, Trash2 } from "lucide-react";
import { SheetCell } from "@/components/groups/sheet-cell";
import type { Fund } from "@/lib/group-split";
import { rowProblem, splitRow } from "@/lib/group-split";
import { PROBLEM_TEXT } from "@/lib/sheet-cells";
import type { SheetColumn } from "@/lib/sheet-navigation";
import { cn } from "@/lib/utils";
import type { GroupMemberClient, GroupRowClient } from "@/types";

export interface SheetRowProps {
  row: GroupRowClient;
  index: number;
  columns: SheetColumn[];
  members: GroupMemberClient[];
  memberIds: string[];
  fund: Fund;
  today: string;
  wide: boolean;
  editable: boolean;
  /** The column Tab stops at, in the one row that has it. */
  tabStop?: SheetColumn;
  /** Columns that could not be sent; "row" when the row itself could not. */
  unsaved?: readonly string[];
  /** Columns that are taking long. */
  slow?: readonly string[];
  /** Positions of the other people in this row, by column. */
  others?: ReadonlyMap<SheetColumn, number>;
  editingColumn?: SheetColumn;
  editor?: React.ReactNode;
}

/** Memoised: typing in one cell must not draw 500 rows of 20 people again. */
export const SheetRow = memo(function SheetRow({
  row,
  index,
  columns,
  members,
  memberIds,
  fund,
  today,
  wide,
  editable,
  tabStop,
  unsaved,
  slow,
  others,
  editingColumn,
  editor,
}: SheetRowProps) {
  const { parts } = splitRow(row, memberIds);
  const problem = rowProblem(row, memberIds, fund);
  const background = problem ? "bg-warning-soft" : "bg-card";
  const number = index + 1;

  return (
    <>
      <tr data-row={row.id} data-wrong={problem ? "" : undefined}>
        <th
          scope="row"
          className={cn(
            "sticky left-0 z-10 h-[45px] border-r border-b p-0 font-normal text-muted-foreground",
            background,
          )}
        >
          {editable && !wide ? (
            <button
              type="button"
              data-action="ask-delete"
              tabIndex={tabStop ? 0 : -1}
              aria-label={`Dòng ${number}, xóa dòng`}
              className="size-full touch-manipulation outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
              {number}
            </button>
          ) : (
            <span className="block px-2.5 text-right">{number}</span>
          )}
        </th>
        {columns.map((column) => (
          <SheetCell
            key={column}
            row={row}
            index={index}
            column={column}
            parts={parts}
            members={members}
            today={today}
            wide={wide}
            editable={editable}
            tabStop={tabStop === column}
            wrong={problem !== null}
            saving={
              unsaved?.includes(column) ? "failed" : slow?.includes(column) ? "slow" : undefined
            }
            other={others?.get(column)}
            editor={editingColumn === column ? editor : undefined}
          />
        ))}
        {editable && wide ? (
          <td className={cn("h-[45px] border-b p-0", background)}>
            <button
              type="button"
              data-action="delete"
              tabIndex={tabStop ? 0 : -1}
              aria-label={`Xóa dòng ${number}`}
              className="flex size-full items-center justify-center text-muted-foreground outline-none hover:bg-muted hover:text-destructive focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
              <Trash2 className="size-4" />
            </button>
          </td>
        ) : null}
      </tr>
      {problem || unsaved ? (
        <tr data-row={row.id}>
          <td
            // The number, and the delete button where there is one.
            colSpan={columns.length + (editable && wide ? 2 : 1)}
            className={cn("border-b p-0 text-warning", background)}
          >
            {/* Stays in view while the columns scroll sideways. */}
            <div className="sticky left-0 flex w-max max-w-full flex-wrap items-center gap-x-4 px-3 font-medium">
              {problem ? (
                <span className="py-1.5">
                  <span className="sr-only">Dòng {number}: </span>
                  {PROBLEM_TEXT[problem]}
                </span>
              ) : null}
              {unsaved ? (
                <button
                  type="button"
                  data-action="retry"
                  className="flex min-h-11 items-center gap-1.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <RotateCw aria-hidden className="size-4" />
                  Chưa lưu, chạm để thử lại
                  <span className="sr-only">dòng {number}</span>
                </button>
              ) : null}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
});
