"use client";

import { useState } from "react";
import { confirmRecurringAction } from "@/actions/recurring";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { DatePicker } from "@/components/date-picker";
import { recordedMessage, useRecurringAction } from "@/components/recurring/use-recurring-action";
import { Field, isNestedOverlay } from "@/components/transactions/transaction-single-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { keyToLocalDate, localDateToKey } from "@/lib/date-range";
import { formatDate } from "@/lib/format";
import type { RecurringRuleClient } from "@/types";

interface RecurringConfirmDialogProps {
  /** The rule whose oldest waiting period is edited; null closes the dialog. */
  rule: RecurringRuleClient | null;
  today: string;
  onOpenChange: (open: boolean) => void;
}

export function RecurringConfirmDialog({
  rule,
  today,
  onOpenChange,
}: RecurringConfirmDialogProps) {
  return (
    <Dialog open={rule !== null} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        {rule ? (
          <ConfirmForm
            key={`${rule.id}-${rule.nextDate}`}
            rule={rule}
            today={today}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ConfirmForm({
  rule,
  today,
  onClose,
}: {
  rule: RecurringRuleClient;
  today: string;
  onClose: () => void;
}) {
  const { pending, run } = useRecurringAction();
  const [amount, setAmount] = useState<number | "">(rule.amount);
  const [occurredDate, setOccurredDate] = useState(rule.nextDate);

  async function onSubmit() {
    const saved = await run(
      () =>
        confirmRecurringAction({
          id: rule.id,
          date: rule.nextDate,
          amount: parseAmountInput(amount),
          occurredDate,
        }),
      recordedMessage(rule),
    );
    if (saved) {
      onClose();
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="break-words pr-6">Ghi {rule.name}</DialogTitle>
        <DialogDescription>
          Kỳ {formatDate(keyToLocalDate(rule.nextDate))} · {rule.walletName}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-3">
        <Field label="Số tiền">
          <AmountInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="Ngày ghi">
          <DatePicker
            value={keyToLocalDate(occurredDate)}
            onChange={(value) => setOccurredDate(localDateToKey(value))}
          />
          {occurredDate > today ? (
            <p className="text-xs text-destructive">Ngày ghi không được sau hôm nay</p>
          ) : null}
        </Field>
      </div>
      <DialogFooter>
        <Button variant="outline" className="h-11 md:h-8" onClick={onClose}>
          Hủy
        </Button>
        <Button
          className="h-11 md:h-8"
          onClick={onSubmit}
          disabled={pending || occurredDate > today}
        >
          {pending ? "Đang ghi..." : "Ghi"}
        </Button>
      </DialogFooter>
    </>
  );
}
