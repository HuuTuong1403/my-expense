"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listInstallmentsAction } from "@/actions/installments";
import { keyToLocalDate } from "@/lib/date-range";
import { formatDate } from "@/lib/format";
import type { InstallmentClient } from "@/types";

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

/**
 * The installment a dialog was opened for, as the current data has it. One that
 * no longer qualifies is forgotten, so that its dialog cannot come back later.
 */
export function useSelectedInstallment(
  items: InstallmentClient[] | undefined,
  qualifies: (item: InstallmentClient) => boolean,
) {
  const [id, setId] = useState<string | null>(null);
  const item = items?.find((entry) => entry.id === id && qualifies(entry)) ?? null;
  if (id !== null && items && !item) {
    setId(null);
  }
  return [item, setId] as const;
}

/**
 * What a dialog shows: `item`, or the last one while the dialog is closing.
 * `setSaving(true)` keeps the same item while its own save refreshes the data.
 */
export function useDialogItem(item: InstallmentClient | null) {
  const [shown, setShown] = useState(item);
  const [saving, setSaving] = useState(false);
  if (item && item !== shown && !(saving && item.id === shown?.id)) {
    setShown(item);
  }
  return { shown, setSaving };
}

/** Formats a "YYYY-MM-DD" key as dd/MM/yyyy. */
export function formatDateKey(key: string): string {
  return formatDate(keyToLocalDate(key));
}
