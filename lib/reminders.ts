import { firstOnOrAfter } from "@/lib/recurrence";
import type { RecurringFrequency } from "@/types";

// What to remind about and how to word it. Amounts are left out on purpose:
// a notification can be read on a locked screen.

export type ReminderKind = "due" | "late";

export interface ReminderItem {
  source: "installment" | "recurring";
  id: string;
  name: string;
  period: string;
  kind: ReminderKind;
  /** Which installment period, e.g. "kỳ 4/12". */
  label?: string;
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
};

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
  const yesterday = new Date(Date.parse(today) - DAY_MS).toISOString().slice(0, 10);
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

/** One notification for everything waiting. `items` must not be empty. */
export function buildMessage(items: ReminderItem[]): PushMessage {
  if (items.length === 1) {
    const [{ source, id, name, kind, label }] = items;
    return {
      title: SINGLE[source][kind],
      body: label ? `${name} · ${label}` : name,
      url: `${SINGLE[source].page}?confirm=${id}`,
    };
  }
  const names = items.map((item) => item.name).join(", ");
  return {
    title: `Có ${items.length} khoản chờ xác nhận`,
    body: names.length > MAX_BODY ? `${names.slice(0, MAX_BODY - 1)}…` : names,
    url: "/",
  };
}
