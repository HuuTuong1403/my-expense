"use client";

import Link from "next/link";
import { ChevronRight, HandCoins } from "lucide-react";
import { useDebts } from "@/components/debts/use-debts";
import { dueDebts, overdueText } from "@/lib/debt";
import { formatVnd } from "@/lib/format";

/** The most overdue debt, on the dashboard. Only leads to the debts page. */
export function DebtDueCard() {
  const { data } = useDebts();
  const due = data ? dueDebts(data.items, data.today) : [];
  const item = due[0];

  if (!data || !item) {
    return null;
  }
  return (
    <div className="rounded-xl bg-primary-soft p-3 text-primary-soft-foreground">
      <Link
        href={`/debts?confirm=${item.id}`}
        className="flex min-h-11 items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <HandCoins className="size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs leading-4 font-medium">Nợ đến hẹn</span>
          <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
            {item.direction === "lend" ? `${item.person} hẹn trả bạn` : `Bạn hẹn trả ${item.person}`}
          </span>
          <span className="block text-[0.8125rem] leading-[1.125rem] font-medium">
            {formatVnd(item.remaining)} ·{" "}
            {item.dueDate === data.today ? "Hôm nay" : overdueText(item.dueDate, data.today)}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0" />
      </Link>
      {due.length > 1 ? (
        <Link
          href={`/debts?tab=${due[1].direction}`}
          className="mt-1 ml-8 inline-flex min-h-11 items-center text-[0.8125rem] font-medium underline-offset-4 hover:underline md:min-h-6"
        >
          và {due.length - 1} khoản khác
        </Link>
      ) : null}
    </div>
  );
}
