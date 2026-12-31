import { formatAmountText } from "@/lib/amount-expression";
import { FUND, type GroupTotals } from "@/lib/group-split";
import { shareMember, type SheetColumn } from "@/lib/sheet-navigation";
import type { GroupMemberClient, GroupSheet } from "@/types";

// Sizes and names of the columns. The phone layout is used below the lg: width.

/** Wide enough for a finger, borders included. */
export const NUMBER_WIDTH = 46;
export const ACTIONS_WIDTH = 46;
const WIDE = { date: 104, payer: 128, what: 208, amount: 128, share: 112 };
const COMPACT = { date: 94, payer: 100, what: 112, amount: 96, share: 88 };

/** Room for the longest number, with the mark of a typed cell. */
function moneyWidth(longest: number, base: number, charWidth: number): number {
  return Math.max(base, Math.ceil(formatAmountText(longest).length * charWidth) + 36);
}

export function columnWidths(sheet: GroupSheet, totals: GroupTotals, wide: boolean) {
  const base = wide ? WIDE : COMPACT;
  const people = Object.values(totals.members).flatMap((member) => Object.values(member));
  const numbers = [totals.amount, totals.contributed, ...people.map(Math.abs)];
  for (const row of sheet.rows) numbers.push(row.amount, ...Object.values(row.shares));
  const longest = numbers.reduce((top, value) => Math.max(top, value), 0);
  const charWidth = wide ? 8.6 : 7.4;
  const amount = moneyWidth(longest, base.amount, charWidth);
  const share = moneyWidth(longest, base.share, charWidth);
  return (column: SheetColumn): number =>
    column === "amount" ? amount : shareMember(column) ? share : base[column as "date"];
}

/** Columns that stay while the rest scrolls sideways: up to "Mục". */
export function frozenOffset(column: SheetColumn, wide: boolean): number | undefined {
  if (!wide) return column === "what" ? NUMBER_WIDTH : undefined;
  if (column === "date") return NUMBER_WIDTH;
  if (column === "payer") return NUMBER_WIDTH + WIDE.date;
  if (column === "what") return NUMBER_WIDTH + WIDE.date + WIDE.payer;
  return undefined;
}

export function columnTitle(
  column: SheetColumn,
  members: GroupMemberClient[],
  wide = true,
): string {
  switch (column) {
    case "date":
      return wide ? "Ngày chi" : "Ngày";
    case "payer":
      return "Người chi";
    case "what":
      return "Mục";
    case "amount":
      return "Số tiền";
    default:
      return members.find((member) => member.id === shareMember(column))?.name ?? "";
  }
}

/** "Số tiền, dòng 6"; a share cell is named by its person. */
export function cellTitle(
  column: SheetColumn,
  members: GroupMemberClient[],
  index: number,
): string {
  const title = columnTitle(column, members);
  return `${shareMember(column) ? `Phần của ${title}` : title}, dòng ${index + 1}`;
}

export function payerName(payer: string | null, members: GroupMemberClient[]): string | null {
  if (payer === FUND) return "Quỹ";
  return members.find((member) => member.id === payer)?.name ?? null;
}
