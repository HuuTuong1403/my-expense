import { firstOnOrAfter } from "@/lib/recurrence";
import type { DebtDirection, RecurringFrequency } from "@/types";

// What to remind about and how to word it. Amounts are left out on purpose:
// a notification can be read on a locked screen.

export type ReminderKind = "due" | "late";

export interface ReminderItem {
  source: "installment" | "recurring" | "debt";
  id: string;
  name: string;
  period: string;
  kind: ReminderKind;
  /** Which installment period, e.g. "kỳ 4/12". */
  label?: string;
  /** The whole text of a notification about this item alone, instead of the name. */
  body?: string;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
}

const DAY_MS = 86_400_000;
const MAX_BODY = 120;

const SINGLE = {
  installment: {
    due: "Đến hạn trả góp",
    late: "Chưa xác nhận trả góp",
    page: "/installments",
  },
  recurring: {
    due: "Khoản định kỳ đến hạn",
    late: "Chưa xác nhận khoản định kỳ",
    page: "/recurring",
  },
  debt: {
    due: "Đến hẹn trả nợ",
    late: "Quá hẹn trả nợ",
    page: "/debts",
  },
};

function dayBefore(date: string): string {
  return new Date(Date.parse(date) - DAY_MS).toISOString().slice(0, 10);
}

/** The dates still worth a reminder today: yesterday and today. */
export function reminderDates(today: string): [string, string] {
  return [dayBefore(today), today];
}

/** The same rule as `reminderFor`, for a single promised date. */
export function dateReminder(
  dueDate: string,
  today: string,
): { period: string; kind: ReminderKind } | null {
  if (!reminderDates(today).includes(dueDate)) {
    return null;
  }
  return { period: dueDate, kind: dueDate === today ? "due" : "late" };
}

export function debtReminderBody(
  direction: DebtDirection,
  person: string,
  kind: ReminderKind,
): string {
  const day = kind === "due" ? "hôm nay" : "hôm qua";
  return direction === "lend"
    ? `${person} hẹn trả bạn ${day}`
    : `Bạn hẹn trả ${person} ${day}`;
}

/**
 * The period worth a reminder today: one that falls due today, or fell due
 * yesterday and is still waiting. Older ones are only shown inside the app.
 */
export function reminderFor(
  schedule: {
    startDate: string;
    frequency: RecurringFrequency;
    /** Oldest period not handled yet. */
    firstPending: string;
    lastDate?: string;
  },
  today: string,
): { period: string; kind: ReminderKind } | null {
  const [yesterday] = reminderDates(today);
  const period = firstOnOrAfter(schedule.startDate, schedule.frequency, yesterday);
  if (
    period > today ||
    period < schedule.firstPending ||
    (schedule.lastDate !== undefined && period > schedule.lastDate)
  ) {
    return null;
  }
  return { period, kind: period === today ? "due" : "late" };
}

/** Cuts by code point, so an emoji is never split in half. */
function shorten(text: string): string {
  if (text.length <= MAX_BODY) {
    return text;
  }
  let cut = "";
  for (const char of text) {
    if (cut.length + char.length >= MAX_BODY) {
      break;
    }
    cut += char;
  }
  return `${cut}…`;
}

/** One notification for everything waiting. `items` must not be empty. */
export function buildMessage(items: ReminderItem[]): PushMessage {
  if (items.length === 1) {
    const [{ source, id, name, kind, label, body }] = items;
    return {
      title: SINGLE[source][kind],
      body: body ?? (label ? `${name} · ${label}` : name),
      url: `${SINGLE[source].page}?confirm=${id}`,
    };
  }
  const names = items.map((item) => item.name).join(", ");
  return {
    title: `Có ${items.length} khoản chờ xác nhận`,
    body: shorten(names),
    url: "/",
  };
}
