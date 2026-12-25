"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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

type Result<T> = { success: true; data?: T } | { success: false; error: string };

/** Runs one write action, reports the outcome and refreshes everything it may touch. */
export function useRecurringAction() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function run<T>(
    action: () => Promise<Result<T>>,
    successMessage: string | ((data: T | undefined) => string),
  ): Promise<boolean> {
    setPending(true);
    try {
      const result = await action();
      if (result.success) {
        toast.success(
          typeof successMessage === "string" ? successMessage : successMessage(result.data),
        );
      } else {
        toast.error(result.error);
      }
      // A failure often means the rule moved on elsewhere, so refresh then too.
      await queryClient.invalidateQueries();
      return result.success;
    } catch (error) {
      console.error("[recurring]", error);
      toast.error("Không kết nối được, hãy thử lại");
      return false;
    } finally {
      setPending(false);
    }
  }

  return { pending, run };
}
