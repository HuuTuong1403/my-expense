"use client";

import { useQuery } from "@tanstack/react-query";
import { listInstallmentsAction } from "@/actions/installments";
import { keyToLocalDate } from "@/lib/date-range";
import { formatDate } from "@/lib/format";

export const INSTALLMENTS_QUERY_KEY = ["installments"];

export function useInstallments() {
  return useQuery({
    queryKey: INSTALLMENTS_QUERY_KEY,
    queryFn: async () => {
      const result = await listInstallmentsAction();
      if (!result.success) {
        throw new Error("Không tải được khoản trả góp");
      }
      return result.data;
    },
  });
}

/** Formats a "YYYY-MM-DD" key as dd/MM/yyyy. */
export function formatDateKey(key: string): string {
  return formatDate(keyToLocalDate(key));
}
