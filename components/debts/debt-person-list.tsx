"use client";

import { useSyncExternalStore } from "react";
import type { DebtTab } from "@/components/debts/use-debts";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { dueState, overdueText, shortDate, type PersonGroup } from "@/lib/debt";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

// Same width as the lg: classes that put the person beside the list.
const WIDE_SCREEN = "(min-width: 64rem)";

function subscribeWidth(onChange: () => void) {
  const media = window.matchMedia(WIDE_SCREEN);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

interface DebtPersonListProps {
  tab: DebtTab;
  groups: PersonGroup[];
  today: string;
  /** Person opened by the user. */
  openedKey?: string;
  /** Person shown beside the list on a wide screen. */
  shownKey?: string;
  onOpen: (key: string) => void;
}

const EMPTY_TEXT: Record<DebtTab, string> = {
  lend: "Không có ai đang nợ bạn.",
  borrow: "Bạn không nợ ai.",
  done: "Chưa có khoản nào đã xong.",
};

export function DebtPersonList({
  tab,
  groups,
  today,
  openedKey,
  shownKey,
  onOpen,
}: DebtPersonListProps) {
  const wide = useSyncExternalStore(
    subscribeWidth,
    () => window.matchMedia(WIDE_SCREEN).matches,
    () => false,
  );
  const currentKey = wide ? shownKey : openedKey;

  if (groups.length === 0) {
    return (
      <Card>
        <p className="px-4 py-4 text-center text-sm text-muted-foreground">{EMPTY_TEXT[tab]}</p>
      </Card>
    );
  }
  return (
    <>
      <Card className="gap-0 py-1">
        {groups.map((group) => (
          <button
            key={group.key}
            type="button"
            aria-current={group.key === currentKey ? "true" : undefined}
            onClick={() => onOpen(group.key)}
            className={cn(
              "flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
              group.key === shownKey && "lg:bg-primary-soft lg:hover:bg-primary-soft",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[0.9375rem] font-semibold text-primary-soft-foreground",
                group.key === shownKey && "lg:bg-card",
              )}
            >
              {Array.from(group.person)[0]?.toLocaleUpperCase("vi")}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
                {group.person}
              </span>
              <span className="block truncate text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
                {group.items.length} khoản
              </span>
            </span>
            {tab === "done" ? null : (
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span
                  className={cn(
                    "text-[0.9375rem] leading-[1.375rem] font-semibold",
                    tab === "lend" ? "text-income" : "text-expense",
                  )}
                >
                  {formatVnd(group.remaining)}
                </span>
                <DueBadge dueDate={group.dueDate} today={today} />
              </span>
            )}
          </button>
        ))}
      </Card>
      <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground lg:hidden">
        {tab === "done"
          ? "Chạm vào một người để xem từng khoản."
          : "Chạm vào một người để xem từng khoản, ghi trả hoặc tất toán."}
      </p>
    </>
  );
}

/** When an active debt is due; nothing without a promised date. */
export function DueBadge({
  dueDate,
  today,
  showDays,
}: {
  dueDate: string | null;
  today: string;
  /** Says how many days a debt is overdue. */
  showDays?: boolean;
}) {
  const state = dueState(dueDate, today);
  if (!dueDate || state === "none") {
    return null;
  }
  if (state === "late") {
    return (
      <Badge className="bg-expense-soft text-expense">
        {showDays ? overdueText(dueDate, today) : "Quá hạn"}
      </Badge>
    );
  }
  return (
    <Badge className="bg-warning-soft text-warning">
      {state === "today" ? "Hôm nay" : `Hẹn ${shortDate(dueDate, today)}`}
    </Badge>
  );
}
