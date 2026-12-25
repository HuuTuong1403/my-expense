"use client";

import { useState } from "react";
import Link from "next/link";
import { confirmRecurringAction } from "@/actions/recurring";
import { AppIcon } from "@/components/app-icon";
import { RecurringConfirmDialog } from "@/components/recurring/recurring-confirm-dialog";
import {
  recordedMessage,
  useRecurringAction,
  useRecurringOverview,
} from "@/components/recurring/use-recurring-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { keyToLocalDate } from "@/lib/date-range";
import { formatDate, formatVnd } from "@/lib/format";
import type { RecurringRuleClient } from "@/types";

/** The oldest period waiting for confirmation, on the dashboard. */
export function RecurringPendingCard() {
  const { data } = useRecurringOverview();
  const { pending, run } = useRecurringAction();
  const [editing, setEditing] = useState<RecurringRuleClient | null>(null);

  const waiting = data?.rules.filter((rule) => rule.pendingCount > 0) ?? [];
  const rule = waiting[0];
  if (!data || !rule) {
    return null;
  }
  const color = rule.categoryColor ?? "#64748b";

  return (
    <Card>
      <CardContent className="space-y-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
            onClick={() => setEditing(rule)}
          >
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-full"
              style={{ color, backgroundColor: `${color}22` }}
            >
              <AppIcon name={rule.categoryIcon ?? "MdCategory"} className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{rule.name}</span>
              <span className="block text-xs text-muted-foreground">
                {formatVnd(rule.amount)} · {rule.walletName}
              </span>
              <span className="block text-xs text-muted-foreground">
                Đến hạn {formatDate(keyToLocalDate(rule.nextDate))}
                {rule.pendingCount > 1 ? ` · Còn ${rule.pendingCount} kỳ` : ""}
              </span>
            </span>
          </button>
          <Button
            className="h-11 px-5 md:h-8"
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
            className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:underline md:min-h-0"
          >
            và {waiting.length - 1} khoản khác
          </Link>
        ) : null}
      </CardContent>
      <RecurringConfirmDialog
        rule={editing}
        today={data.today}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
    </Card>
  );
}
