import { toVnDateKey } from "@/lib/date-range";
import type { TransactionClient } from "@/types";

export interface DayGroup {
  dateKey: string;
  items: TransactionClient[];
  /** Thu − chi of the day. */
  net: number;
}

/** Days in Vietnam time, in the order of the rows. */
export function groupByDay(items: TransactionClient[]): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  for (const item of items) {
    const dateKey = toVnDateKey(item.occurredAt);
    const group = groups.get(dateKey) ?? { dateKey, items: [], net: 0 };
    groups.set(dateKey, group);
    group.items.push(item);
    if (item.type === "income" || item.type === "expense") {
      group.net += item.type === "income" ? item.amount : -item.amount;
    }
  }
  return [...groups.values()];
}
