"use client";

import { useState } from "react";
import { settleInstallmentAction } from "@/actions/installments";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { DatePicker } from "@/components/date-picker";
import { useDialogItem } from "@/components/installments/use-installments";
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

interface InstallmentSettleDialogProps {
  /** The installment being paid off early; null closes the dialog. */
  item: InstallmentClient | null;
  today: string;
  onOpenChange: (open: boolean) => void;
}

export function InstallmentSettleDialog({
  item,
  today,
  onOpenChange,
}: InstallmentSettleDialogProps) {
  const { shown } = useDialogItem(item);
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
          <SettleForm
            key={`${shown.id}-${shown.paidCount}`}
            item={shown}
            today={today}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SettleForm({
  item,
  today,
  onClose,
}: {
  item: InstallmentClient;
  today: string;
  onClose: () => void;
}) {
  const { pending, run } = useAction();
  const [amount, setAmount] = useState<number | "">(item.remainingPrincipal);
  const [date, setDate] = useState(today);

  async function onSubmit() {
    const saved = await run(
      () =>
        settleInstallmentAction({
          id: item.id,
          paidCount: item.paidCount,
          amount: parseAmountInput(amount),
          date,
        }),
      `Đã tất toán ${item.name}`,
    );
    if (saved) {
      onClose();
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="break-words pr-6">Tất toán {item.name}</DialogTitle>
        <DialogDescription>
          Còn {item.months - item.paidCount} kỳ · {item.walletName}
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-1 gap-3">
        <Field label="Số tiền">
          <AmountInput value={amount} onChange={setAmount} ariaLabel="Số tiền" />
          <p className="text-xs text-muted-foreground">
            Sửa số tiền nếu có phí phạt trả trước hạn.
          </p>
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
          {pending ? "Đang ghi..." : "Tất toán"}
        </Button>
      </DialogFooter>
    </>
  );
}
