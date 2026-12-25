"use client";

import { useState } from "react";
import Link from "next/link";
import { Repeat } from "lucide-react";
import { confirmRecurringAction } from "@/actions/recurring";
import { RecurringConfirmDialog } from "@/components/recurring/recurring-confirm-dialog";
import {
  recordedMessage,
  useRecurringOverview,
} from "@/components/recurring/use-recurring-action";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import { keyToLocalDate } from "@/lib/date-range";
import { formatDate, formatVnd } from "@/lib/format";
import type { RecurringRuleClient } from "@/types";

/** The oldest period waiting for confirmation, on the dashboard. */
export function RecurringPendingCard() {
  const { data } = useRecurringOverview();
  const { pending, run } = useAction();
  const [editing, setEditing] = useState<RecurringRuleClient | null>(null);

  const waiting = data?.rules.filter((rule) => rule.pendingCount > 0) ?? [];
  const rule = waiting[0];
  if (!data || !rule) {
    return null;
  }

  return (
    <div className="rounded-xl bg-primary-soft p-3 text-primary-soft-foreground">
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => setEditing(rule)}
        >
          <Repeat className="size-5 shrink-0" />
          <span className="min-w-0">
            <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
              {rule.name} đến hạn
            </span>
            <span className="block text-[0.8125rem] leading-[1.125rem] font-medium">
              {formatVnd(rule.amount)} · {rule.walletName}
            </span>
            <span className="block text-xs leading-4 font-medium">
              Kỳ {formatDate(keyToLocalDate(rule.nextDate))}
              {rule.pendingCount > 1 ? ` · Còn ${rule.pendingCount} kỳ` : ""}
            </span>
          </span>
        </button>
        <Button
          className="h-11 px-5"
          disabled={pending}
          onClick={() =>
            run(
              () => confirmRecurringAction({ id: rule.id, date: rule.nextDate }),
              recordedMessage(rule),
            )
          }
        >
          Ghi
        </Button>
      </div>
      {waiting.length > 1 ? (
        <Link
          href="/recurring"
          className="mt-1 ml-8 inline-flex min-h-11 items-center text-[0.8125rem] font-medium underline-offset-4 hover:underline md:min-h-6"
        >
          và {waiting.length - 1} khoản khác
        </Link>
      ) : null}
      <RecurringConfirmDialog
        rule={editing}
        today={data.today}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
    </div>
  );
}
