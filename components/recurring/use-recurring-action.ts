"use client";

import { useQuery } from "@tanstack/react-query";
import { listRecurringAction } from "@/actions/recurring";
import { keyToLocalDate } from "@/lib/date-range";
import { formatDate } from "@/lib/format";
import type { RecurringRuleClient } from "@/types";

export const RECURRING_QUERY_KEY = ["recurring"];

export function useRecurringOverview() {
  return useQuery({
    queryKey: RECURRING_QUERY_KEY,
    queryFn: async () => (await listRecurringAction()).data,
  });
}

/** Names the period, so confirming several in a row is not mistaken for a failed tap. */
export function recordedMessage(rule: RecurringRuleClient): string {
  return `Đã ghi ${rule.name}, kỳ ${formatDate(keyToLocalDate(rule.nextDate))}`;
}
