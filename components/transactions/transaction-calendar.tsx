"use client";

import type { ComponentType } from "react";
import dynamic from "next/dynamic";

interface TransactionCalendarProps {
  keyword: string;
  walletId: string;
  categoryIds: string[];
  minAmount?: number;
  maxAmount?: number;
  onSelectDay: (date: string) => void;
}

export const TransactionCalendar = dynamic(
  () =>
    import("./transaction-calendar-inner").then(
      (mod) => mod.TransactionCalendarInner,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-96 animate-pulse rounded-xl bg-muted ring-1 ring-foreground/10" />
    ),
  },
) as ComponentType<TransactionCalendarProps>;
