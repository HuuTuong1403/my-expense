"use client";

import { useState } from "react";
import { confirmInstallmentAction } from "@/actions/installments";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { DatePicker } from "@/components/date-picker";
import { formatDateKey, useDialogItem } from "@/components/installments/use-installments";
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
import { useAction } from "@/components/use-action";
import { keyToLocalDate, localDateToKey } from "@/lib/date-range";
import type { InstallmentClient } from "@/types";

interface InstallmentConfirmDialogProps {
  /** The installment whose oldest due period is recorded; null closes the dialog. */
  item: InstallmentClient | null;
  today: string;
  onOpenChange: (open: boolean) => void;
}

export function InstallmentConfirmDialog({
  item,
  today,
  onOpenChange,
}: InstallmentConfirmDialogProps) {
  const { shown, setSaving } = useDialogItem(item);
  return (
    <Dialog open={item !== null} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        {shown ? (
          <ConfirmForm
            key={`${shown.id}-${shown.paidCount}`}
            item={shown}
            today={today}
            onSavingChange={setSaving}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ConfirmForm({
  item,
  today,
  onSavingChange,
  onClose,
}: {
  item: InstallmentClient;
  today: string;
  onSavingChange: (saving: boolean) => void;
  onClose: () => void;
}) {
  const { pending, run } = useAction();
  const period = item.paidCount + 1;
  const dueDate = item.nextDate ?? today;
  const [amount, setAmount] = useState<number | "">(item.nextAmount);
  const [date, setDate] = useState(dueDate);

  async function onSubmit() {
    onSavingChange(true);
    const saved = await run(
      () =>
        confirmInstallmentAction({
          id: item.id,
          period,
          amount: parseAmountInput(amount),
          date,
        }),
      `Đã ghi ${item.name}, kỳ ${period}/${item.months}`,
    );
    if (saved) {
      onClose();
    }
    onSavingChange(false);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="break-words pr-6">Ghi {item.name}</DialogTitle>
        <DialogDescription>
          Kỳ {period}/{item.months} · {formatDateKey(dueDate)} · {item.walletName}
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-1 gap-3">
        <Field label="Số tiền">
          <AmountInput value={amount} onChange={setAmount} ariaLabel="Số tiền" />
        </Field>
        <Field label="Ngày ghi">
          <DatePicker
            value={keyToLocalDate(date)}
            onChange={(value) => setDate(localDateToKey(value))}
          />
          {date > today ? (
            <p className="text-xs text-destructive">Ngày ghi không được sau hôm nay</p>
          ) : null}
        </Field>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Hủy
        </Button>
        <Button onClick={onSubmit} disabled={pending || date > today}>
          {pending ? "Đang ghi..." : "Ghi"}
        </Button>
      </DialogFooter>
    </>
  );
}
