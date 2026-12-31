import { differenceInCalendarDays } from "date-fns";
import { keyToLocalDate } from "@/lib/date-range";
import type { DebtClient, DebtDirection } from "@/types";

// Pure rules for debts. Kept free of server imports so the form can share it.

export const MAX_DEBTS = 500;
export const MAX_PAYMENTS = 100;

/** The transaction that opens a debt, or one that pays it back. */
export type DebtEntry = "opening" | "payment";

export function cleanPerson(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Same key for one person however the name was typed; accents still count. */
export function personKey(name: string): string {
  return cleanPerson(name).toLocaleLowerCase("vi");
}

export function moneyDirection(
  direction: DebtDirection,
  entry: DebtEntry,
): "in" | "out" {
  // Lending sends money out first; borrowing brings it in first.
  return (direction === "lend") === (entry === "opening") ? "out" : "in";
}

export function debtNote(
  debt: { direction: DebtDirection; person: string; note: string },
  entry: DebtEntry,
): string {
  const { direction, person, note } = debt;
  let text: string;
  if (direction === "lend") {
    text = entry === "opening" ? `Cho ${person} vay` : `${person} trả nợ`;
  } else {
    text = entry === "opening" ? `Vay của ${person}` : `Trả nợ ${person}`;
  }
  return note ? `${text} · ${note}` : text;
}

export type DueState = "late" | "today" | "upcoming" | "none";

export function dueState(dueDate: string | null, today: string): DueState {
  if (!dueDate) return "none";
  if (dueDate < today) return "late";
  return dueDate === today ? "today" : "upcoming";
}

/** dd/MM, with the year only for a far date in another year. */
export function shortDate(key: string, today: string): string {
  const [year, month, day] = key.split("-");
  const near =
    today.startsWith(year) ||
    Math.abs(differenceInCalendarDays(keyToLocalDate(key), keyToLocalDate(today))) < 180;
  return `${day}/${month}${near ? "" : `/${year}`}`;
}

export function overdueText(dueDate: string, today: string): string {
  return `Quá hạn ${differenceInCalendarDays(keyToLocalDate(today), keyToLocalDate(dueDate))} ngày`;
}

/** Active debts due today or overdue, the most overdue first. */
export function dueDebts(items: DebtClient[], today: string) {
  return items
    .filter(
      (item): item is DebtClient & { dueDate: string } =>
        item.status === "active" && item.dueDate !== null && item.dueDate <= today,
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export interface PersonGroup {
  key: string;
  person: string;
  items: DebtClient[];
  remaining: number;
  /** Earliest promised date among the items. */
  dueDate: string | null;
}

/** Earliest promised date first, people without one last, then by name. */
export function groupByPerson(items: DebtClient[]): PersonGroup[] {
  const groups = new Map<string, PersonGroup>();
  for (const item of items) {
    const key = personKey(item.person);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        person: item.person,
        items: [],
        remaining: 0,
        dueDate: null,
      };
      groups.set(key, group);
    }
    group.items.push(item);
    group.remaining += item.remaining;
    if (item.dueDate && (!group.dueDate || item.dueDate < group.dueDate)) {
      group.dueDate = item.dueDate;
    }
  }
  return [...groups.values()].sort((a, b) => {
    if (a.dueDate !== b.dueDate) {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    }
    return a.person.localeCompare(b.person, "vi");
  });
}

export function debtTotals(items: DebtClient[]): {
  lend: number;
  borrow: number;
} {
  const totals = { lend: 0, borrow: 0 };
  for (const item of items) {
    totals[item.direction] += item.remaining;
  }
  return totals;
}
