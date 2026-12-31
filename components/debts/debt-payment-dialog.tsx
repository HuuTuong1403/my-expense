"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { payDebtAction } from "@/actions/debts";
import { listWallets } from "@/actions/wallets";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { DatePicker } from "@/components/date-picker";
import { NO_WALLET, debtTitle } from "@/components/debts/use-debts";
import { useDialogItem } from "@/components/installments/use-installments";
import {
  Field,
  WalletSelect,
  isNestedOverlay,
} from "@/components/transactions/transaction-single-form";
import { rememberLastWallet } from "@/components/transactions/use-default-wallet";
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
import { moneyDirection } from "@/lib/debt";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DebtClient } from "@/types";

export type PayMode = "partial" | "settle";

const NONE = "none";

interface DebtPaymentDialogProps {
  /** The active debt being paid; null closes the dialog. */
  item: DebtClient | null;
  mode: PayMode;
  today: string;
  onOpenChange: (open: boolean) => void;
}

export function DebtPaymentDialog({ item, mode, today, onOpenChange }: DebtPaymentDialogProps) {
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
          // Not keyed by the paid amount: what was typed survives a refused save.
          <PaymentForm
            key={`${shown.id}-${mode}`}
            item={shown}
            mode={mode}
            today={today}
            onSavingChange={setSaving}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({
  item,
  mode,
  today,
  onSavingChange,
  onClose,
}: {
  item: DebtClient;
  mode: PayMode;
  today: string;
  onSavingChange: (saving: boolean) => void;
  onClose: () => void;
}) {
  const { pending, run } = useAction();
  const settling = mode === "settle";
  const { person, remaining } = item;
  const moneyIn = moneyDirection(item.direction, "payment") === "in";
  const [typedAmount, setTypedAmount] = useState<number | "">("");
  // null means today, also when the day changes while the dialog is open.
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  // null means "the wallet the debt started with".
  const [pickedWallet, setPickedWallet] = useState<string | null>(null);

  const walletsQuery = useQuery({ queryKey: ["wallets"], queryFn: () => listWallets(false) });
  const firstWallet = item.walletUsable ? item.walletId : null;
  const options = useMemo(() => {
    const wallets = (walletsQuery.data ?? []).map(({ id, name }) => ({ id, name }));
    // Its name is known before the list of wallets arrives.
    if (firstWallet && !wallets.some((wallet) => wallet.id === firstWallet)) {
      wallets.unshift({ id: firstWallet, name: item.walletName ?? "" });
    }
    return [...wallets, { id: NONE, name: NO_WALLET }];
  }, [walletsQuery.data, firstWallet, item.walletName]);
  const wallet =
    options.find((option) => option.id === pickedWallet) ??
    options.find((option) => option.id === (firstWallet ?? NONE));
  const walletId = wallet && wallet.id !== NONE ? wallet.id : null;

  const amount = settling ? remaining : parseAmountInput(typedAmount);
  const date = settling ? today : (pickedDate ?? today);
  const left = remaining - amount;
  const badDate = date < item.date || date > today;

  async function onSubmit() {
    onSavingChange(true);
    const saved = await run(
      () => payDebtAction({ id: item.id, paidAmount: item.paidAmount, amount, date, walletId }),
      left === 0 ? "Đã tất toán khoản nợ" : `Đã ghi lần trả ${formatVnd(amount)}`,
    );
    if (saved) {
      rememberLastWallet(walletId ?? "");
      onClose();
    }
    onSavingChange(false);
  }

  return (
    <>
      <DialogHeader className="min-w-0 break-words">
        <DialogTitle>
          {settling
            ? "Tất toán khoản nợ?"
            : moneyIn
              ? `${person} trả một phần`
              : `Trả một phần cho ${person}`}
        </DialogTitle>
        <DialogDescription>
          {debtTitle(item)} · {settling ? person : `còn nợ ${formatVnd(remaining)}`}
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-1 gap-3 break-words">
        {settling ? (
          <div className="rounded-xl border bg-card px-4 py-3 text-center">
            <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
              {moneyIn ? `${person} trả nốt` : "Bạn trả nốt"}
            </p>
            <p
              className={cn(
                "text-[1.75rem] leading-10 font-bold",
                moneyIn ? "text-income" : "text-expense",
              )}
            >
              {formatVnd(remaining)}
            </p>
          </div>
        ) : (
          <Field label="Số tiền trả">
            <AmountInput
              value={typedAmount}
              onChange={setTypedAmount}
              ariaLabel="Số tiền trả"
              inputClassName={cn(
                "text-lg font-semibold md:text-lg",
                moneyIn ? "text-income" : "text-expense",
              )}
            />
            {left < 0 ? (
              <p className="text-xs text-destructive">
                Số tiền trả không được quá số còn nợ {formatVnd(remaining)}
              </p>
            ) : null}
          </Field>
        )}
        <div className="grid grid-cols-1 gap-1.5">
          <WalletSelect
            label={moneyIn ? "Tiền vào ví" : "Lấy tiền từ ví"}
            value={wallet?.id ?? NONE}
            onChange={setPickedWallet}
            wallets={options}
          />
          {item.walletId && !item.walletUsable && !walletId ? (
            <p className="text-xs text-warning">
              {item.walletName ? `Ví ${item.walletName}` : "Ví ban đầu"} không còn dùng được, hãy
              chọn ví khác nếu cần.
            </p>
          ) : null}
        </div>
        {settling ? null : (
          <Field label="Ngày trả">
            <DatePicker
              label="Ngày trả"
              value={keyToLocalDate(date)}
              onChange={(value) => setPickedDate(localDateToKey(value))}
            />
            {badDate ? (
              <p className="text-xs text-destructive">Ngày trả phải từ ngày vay đến hôm nay</p>
            ) : null}
          </Field>
        )}
        <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
          {settling
            ? `${
                walletId
                  ? `${wallet?.name} sẽ ${moneyIn ? "được cộng" : "bị trừ"} ${formatVnd(remaining)}.`
                  : "Số dư các ví không đổi."
              } Khoản này chuyển sang mục Đã xong.`
            : left > 0
              ? moneyIn
                ? `Sau lần này ${person} còn nợ ${formatVnd(left)}`
                : `Sau lần này bạn còn nợ ${person} ${formatVnd(left)}`
              : left === 0
                ? "Trả đủ số còn nợ, khoản này chuyển sang mục Đã xong."
                : null}
        </p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Hủy
        </Button>
        <Button onClick={onSubmit} disabled={pending || left < 0 || badDate}>
          {pending ? "Đang ghi..." : settling ? "Đã tất toán" : "Ghi lần trả"}
        </Button>
      </DialogFooter>
    </>
  );
}
