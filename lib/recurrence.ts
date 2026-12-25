import type { RecurringFrequency } from "@/types";

// Dates are "YYYY-MM-DD" Vietnam calendar days, so they compare as strings.
// All math runs on UTC midnight to stay independent of the machine's zone.

export const MAX_OCCURRENCES_PER_RUN = 60;

const DAY_MS = 86_400_000;
const WEEKDAYS = [
  "Chủ nhật",
  "thứ Hai",
  "thứ Ba",
  "thứ Tư",
  "thứ Năm",
  "thứ Sáu",
  "thứ Bảy",
];

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function toUtc(date: string): number {
  const { year, month, day } = parts(date);
  return Date.UTC(year, month - 1, day);
}

function toKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The n-th period, always counted from the anchor so day 31 is never lost. */
export function occurrence(
  startDate: string,
  frequency: RecurringFrequency,
  n: number,
): string {
  if (frequency === "week") {
    return toKey(toUtc(startDate) + n * 7 * DAY_MS);
  }
  const { year, month, day } = parts(startDate);
  const monthIndex = month - 1 + n * (frequency === "year" ? 12 : 1);
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return toKey(Date.UTC(year, monthIndex, Math.min(day, lastDay)));
}

/** First period strictly after `date`. */
export function nextAfter(
  startDate: string,
  frequency: RecurringFrequency,
  date: string,
): string {
  if (date < startDate) {
    return startDate;
  }
  const from = parts(startDate);
  const to = parts(date);
  let n: number;
  if (frequency === "week") {
    n = Math.floor((toUtc(date) - toUtc(startDate)) / (7 * DAY_MS));
  } else if (frequency === "month") {
    n = (to.year - from.year) * 12 + to.month - from.month;
  } else {
    n = to.year - from.year;
  }
  while (occurrence(startDate, frequency, n) <= date) {
    n += 1;
  }
  return occurrence(startDate, frequency, n);
}

export function firstOnOrAfter(
  startDate: string,
  frequency: RecurringFrequency,
  date: string,
): string {
  return nextAfter(startDate, frequency, toKey(toUtc(date) - DAY_MS));
}

export function dueDates(
  rule: { startDate: string; nextDate: string; frequency: RecurringFrequency },
  today: string,
  limit = MAX_OCCURRENCES_PER_RUN,
): string[] {
  const dates: string[] = [];
  let date = rule.nextDate;
  while (date <= today && dates.length < limit) {
    dates.push(date);
    date = nextAfter(rule.startDate, rule.frequency, date);
  }
  return dates;
}

export function monthlyEquivalent(
  amount: number,
  frequency: RecurringFrequency,
): number {
  if (frequency === "week") {
    return Math.round((amount * 52) / 12);
  }
  return frequency === "year" ? Math.round(amount / 12) : amount;
}

export function describeSchedule(
  frequency: RecurringFrequency,
  date: string,
): string {
  const { month, day } = parts(date);
  if (frequency === "week") {
    return `Ghi vào ${WEEKDAYS[new Date(toUtc(date)).getUTCDay()]} hằng tuần`;
  }
  if (frequency === "year") {
    return `Ghi vào ngày ${day}/${month} hằng năm`;
  }
  const clampNote = day > 28 ? ", tháng thiếu ngày sẽ ghi vào ngày cuối tháng" : "";
  return `Ghi vào ngày ${day} hằng tháng${clampNote}`;
}

export function occurredAtOf(date: string): Date {
  return new Date(`${date}T08:00:00+07:00`);
}
