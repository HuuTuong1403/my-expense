"use client";

import Link from "next/link";
import { CreditCard } from "lucide-react";
import { InstallmentConfirmDialog } from "@/components/installments/installment-confirm-dialog";
import {
  formatDateKey,
  useInstallments,
  useSelectedInstallment,
} from "@/components/installments/use-installments";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/lib/format";

/** The installment with the oldest due period, on the dashboard. */
export function InstallmentPendingCard() {
  const { data } = useInstallments();
  const [confirming, setConfirmingId] = useSelectedInstallment(
    data?.items,
    (item) => item.pendingCount > 0,
  );

  if (!data) {
    return null;
  }
  const due = data.items.filter((item) => item.pendingCount > 0);
  const item = due[0];

  // The dialog stays outside the card, to close properly when nothing is left due.
  return (
    <>
      {item?.nextDate ? (
        <div className="rounded-xl bg-primary-soft p-3 text-primary-soft-foreground">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              onClick={() => setConfirmingId(item.id)}
            >
              <CreditCard className="size-5 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
                  {item.name} đến hạn
                </span>
                <span className="block text-[0.8125rem] leading-[1.125rem] font-medium">
                  {formatVnd(item.nextAmount)} · {item.walletName}
                </span>
                <span className="block text-xs leading-4 font-medium">
                  Kỳ {item.paidCount + 1}/{item.months} · {formatDateKey(item.nextDate)}
                  {item.pendingCount > 1 ? ` · Còn ${item.pendingCount} kỳ` : ""}
                </span>
              </span>
            </button>
            <Button className="h-11 px-5" onClick={() => setConfirmingId(item.id)}>
              Xác nhận
            </Button>
          </div>
          {due.length > 1 ? (
            <Link
              href="/installments"
              className="mt-1 ml-8 inline-flex min-h-11 items-center text-[0.8125rem] font-medium underline-offset-4 hover:underline md:min-h-6"
            >
              và {due.length - 1} khoản khác
            </Link>
          ) : null}
        </div>
      ) : null}
      <InstallmentConfirmDialog
        item={confirming}
        today={data.today}
        onOpenChange={(open) => {
          if (!open) setConfirmingId(null);
        }}
      />
    </>
  );
}
