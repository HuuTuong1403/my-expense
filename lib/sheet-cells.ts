import {
  evaluateAmount,
  formatAmountText,
  isFormattedNumber,
} from "@/lib/amount-expression";
import type { CellChange } from "@/lib/group-rows";
import { splitRow, type RowProblem } from "@/lib/group-split";
import { pressKey, type KeypadKey } from "@/lib/keypad";
import { shareMember, type SheetColumn } from "@/lib/sheet-navigation";
import { applyChange } from "@/lib/sheet-overlay";
import type { GroupRowClient } from "@/types";

// The text typed in a cell and the change it stands for. Pure.

/** The server's bound: 12 digits. */
const MAX_MONEY = 999_999_999_999;

export const PROBLEM_TEXT: Record<RowProblem, string> = {
  over: "Tổng phần chia lớn hơn số tiền",
  under: "Tổng phần chia chưa bằng số tiền",
  payer: "Chưa chọn người chi",
};

export function signedMoney(value: number): string {
  return (value < 0 ? "−" : "") + formatAmountText(value);
}

/** null for an empty cell. Unlike the other money fields of the app, 0 is a value here. */
export function parseMoney(text: string): number | null | "invalid" {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (/^0+$/.test(trimmed)) return 0;
  // An operator still waiting for its second number is ignored, as on the keypad.
  const expression = trimmed.replace(/\s*[+−×÷]$/, "").replaceAll("−", "-");
  const value = evaluateAmount(expression);
  return value === null || value > MAX_MONEY ? "invalid" : value;
}

/** The app's keypad, which has no way to type a lone 0. */
export function pressCellKey(text: string, key: KeypadKey): string {
  const isDigit = /^\d+$/.test(key);
  if (text !== "" && text !== "0") return pressKey(text, key);
  if (isDigit) return pressKey("", key) || "0";
  return key === "back" ? "" : text;
}

/** What the editor of a cell starts with; empty for a share that is split automatically. */
export function cellText(row: GroupRowClient, column: SheetColumn): string {
  if (column === "what") return row.what;
  if (column === "amount") return row.amount === 0 ? "" : formatAmountText(row.amount);
  const memberId = shareMember(column);
  return memberId && Object.hasOwn(row.shares, memberId)
    ? formatAmountText(row.shares[memberId])
    : "";
}

function draftChange(column: SheetColumn, draft: string): CellChange | "invalid" | null {
  if (column === "what") return { field: "what", value: draft.trim() };
  const value = parseMoney(draft);
  if (value === "invalid") return "invalid";
  if (column === "amount") return { field: "amount", value: value ?? 0 };
  const memberId = shareMember(column);
  return memberId ? { field: "share", memberId, value } : null;
}

export function isSameValue(row: GroupRowClient, change: CellChange): boolean {
  if (change.field !== "share") return row[change.field] === change.value;
  const typed = Object.hasOwn(row.shares, change.memberId) ? row.shares[change.memberId] : null;
  return typed === change.value;
}

/** What leaving a text or money cell changes; null when that is nothing. */
export function cellChange(
  row: GroupRowClient,
  column: SheetColumn,
  draft: string,
  start: string,
): CellChange | "invalid" | null {
  // Compared with where typing started: the value may have changed elsewhere since.
  if (draft === start) return null;
  const change = draftChange(column, draft);
  return change === null || change === "invalid" || !isSameValue(row, change) ? change : null;
}

/** The line over the keypad: the result so far and what the others get. */
export function moneyHint(
  row: GroupRowClient,
  column: SheetColumn,
  draft: string,
  memberIds: string[],
): string {
  const change = draftChange(column, draft);
  if (change === "invalid") return "Phép tính chưa đúng";
  if (change === null) return "";
  const next = applyChange(row, change);
  const { parts, problem } = splitRow(next, memberIds);
  const result =
    draft.trim() !== "" && !isFormattedNumber(draft)
      ? `= ${formatAmountText(Number(parseMoney(draft)))} ₫`
      : "";
  const free = memberIds.filter((id) => !Object.hasOwn(next.shares, id));
  let split = "";
  if (problem === "over" || problem === "under") split = PROBLEM_TEXT[problem];
  else if (next.amount > 0 && free.length > 0) {
    // The last one: the odd dong go to the first ones.
    const each = formatAmountText(parts[free[free.length - 1]]);
    split = `${free.length < memberIds.length ? "Còn lại mỗi người" : "Mỗi người"} ${each} ₫`;
  }
  return [result, split].filter(Boolean).join(" · ");
}
