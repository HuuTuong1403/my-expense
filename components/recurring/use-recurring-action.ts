"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listRecurringAction } from "@/actions/recurring";

export const RECURRING_QUERY_KEY = ["recurring"];

export function useRecurringOverview() {
  return useQuery({
    queryKey: RECURRING_QUERY_KEY,
    queryFn: async () => (await listRecurringAction()).data,
  });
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
