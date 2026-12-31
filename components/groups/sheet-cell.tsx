import { ChevronDown } from "lucide-react";
import { memberColor } from "@/components/groups/member-avatar";
import { cellTitle, frozenOffset, payerName } from "@/components/groups/sheet-layout";
import { formatAmountText } from "@/lib/amount-expression";
import { shortDate } from "@/lib/debt";
import { isMoneyColumn, shareMember, type SheetColumn } from "@/lib/sheet-navigation";
import { cn } from "@/lib/utils";
import type { GroupMemberClient, GroupRowClient } from "@/types";

export interface SheetCellProps {
  row: GroupRowClient;
  index: number;
  column: SheetColumn;
  /** What each person pays of the row. */
  parts: Record<string, number>;
  members: GroupMemberClient[];
  today: string;
  wide: boolean;
  editable: boolean;
  /** The one cell of the table that Tab stops at. */
  tabStop: boolean;
  /** The row is left out of the totals. */
  wrong: boolean;
  /** Said in the cell: the value is not on the server. */
  saving?: "slow" | "failed";
  /** Position, in the members, of whoever else is in this cell. */
  other?: number;
  /** Replaces the value while this cell is typed in. */
  editor?: React.ReactNode;
}

function cellValue({ row, column, parts, members, today }: SheetCellProps): string {
  if (column === "what") return row.what;
  if (column === "date") return shortDate(row.date, today);
  if (column === "payer") return payerName(row.payer, members) ?? "";
  if (column === "amount") return row.amount === 0 ? "" : formatAmountText(row.amount);
  const memberId = shareMember(column) ?? "";
  // Nothing to split yet; a number typed by hand is always shown.
  if (row.amount === 0 && !Object.hasOwn(row.shares, memberId)) return "";
  return formatAmountText(parts[memberId]);
}

export function SheetCell(props: SheetCellProps) {
  const { row, index, column, parts, members, wide, editable, tabStop, wrong, saving } = props;
  const { other, editor } = props;
  const value = cellValue(props);
  const money = isMoneyColumn(column);
  const memberId = shareMember(column);
  const typed = memberId !== null && Object.hasOwn(row.shares, memberId);
  const excluded = memberId !== null && value !== "" && parts[memberId] === 0;
  const left = frozenOffset(column, wide);
  const savingText = saving === "failed" ? "Chưa lưu" : saving === "slow" ? "Đang lưu…" : null;

  const content = (
    <>
      <span
        className={cn(
          "flex min-w-0 items-center gap-1.5",
          money ? "justify-end" : "flex-1",
          column === "amount" && wide && "text-[0.9375rem] font-semibold",
          excluded && "text-muted-foreground",
        )}
      >
        {typed ? <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-warning" /> : null}
        <span
          className={cn(
            column === "what" && !editable
              ? // A reader cannot open the cell to see the rest: the row grows instead.
                cn("min-w-0 py-1 leading-4 break-words", other !== undefined && "pt-3 pb-0")
              : // One line when something else needs the room of the second.
                column === "what" && !savingText && other === undefined
                ? "line-clamp-2 leading-4 break-words"
                : "truncate",
            savingText && other !== undefined && "leading-4",
          )}
        >
          {value || (column === "payer" ? <span className="text-muted-foreground">Chọn</span> : "")}
        </span>
      </span>
      {column === "payer" && editable ? (
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      ) : null}
    </>
  );
  const box = cn(
    "flex size-full items-center gap-1 px-2.5",
    money && "justify-end",
    // Above the note at the bottom, and still under the name at the top.
    savingText && (other === undefined ? "pb-3" : "pb-1"),
  );
  const spoken = [value || "trống", typed && "nhập tay", savingText?.toLowerCase()]
    .filter(Boolean)
    .join(", ");

  return (
    <td
      data-column={column}
      style={left === undefined ? undefined : { left }}
      className={cn(
        "h-[45px] border-r border-b p-0 last:border-r-0",
        left === undefined ? "relative" : "sticky z-10",
        wrong ? "bg-warning-soft" : excluded ? "bg-muted" : "bg-card",
      )}
    >
      {editor ??
        (editable ? (
          <button
            type="button"
            data-action="edit"
            tabIndex={tabStop ? 0 : -1}
            aria-label={`${cellTitle(column, members, index)}: ${spoken}`}
            className={cn(
              box,
              "touch-manipulation text-left outline-none hover:bg-primary-soft/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
            )}
          >
            {content}
          </button>
        ) : (
          <div className={box}>
            {content}
            {typed ? <span className="sr-only">, nhập tay</span> : null}
          </div>
        ))}
      {savingText ? (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute bottom-0.5 text-[0.6875rem] leading-3.5 font-medium",
            saving === "failed" ? "text-warning" : "text-muted-foreground",
            money ? "right-2.5" : "left-2.5",
          )}
        >
          {savingText}
        </span>
      ) : null}
      {other !== undefined ? <OtherPerson member={members[other]} index={other} /> : null}
    </td>
  );
}

/** Someone else in this cell: an outline, and the name above the text. */
function OtherPerson({ member, index }: { member: GroupMemberClient; index: number }) {
  const color = memberColor(index);
  return (
    <span
      className="pointer-events-none absolute inset-0 outline-2 -outline-offset-2"
      style={{ outlineColor: color }}
    >
      <span
        className="absolute top-0 left-0 block max-w-full truncate px-1 text-[0.625rem] leading-3 font-semibold text-background"
        // Mixed with the text colour, so that the name stays readable on it.
        style={{ backgroundColor: `color-mix(in srgb, ${color} 65%, var(--foreground))` }}
      >
        <span className="sr-only">Đang sửa: </span>
        {member.name}
      </span>
    </span>
  );
}
