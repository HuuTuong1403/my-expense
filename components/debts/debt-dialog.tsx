"use client";

import { useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { createDebtAction, updateDebtAction } from "@/actions/debts";
import { listWallets } from "@/actions/wallets";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { DatePicker } from "@/components/date-picker";
import { walletLabel } from "@/components/debts/use-debts";
import {
  Field,
  WalletSelect,
  isNestedOverlay,
} from "@/components/transactions/transaction-single-form";
import {
  rememberLastWallet,
  useDefaultWallet,
} from "@/components/transactions/use-default-wallet";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAction } from "@/components/use-action";
import { keyToLocalDate, localDateToKey } from "@/lib/date-range";
import { formatVnd } from "@/lib/format";
import type { DebtClient, DebtDirection } from "@/types";

interface DebtFormProps {
  /** The debt being edited, as the current data has it; null adds one. */
  item: DebtClient | null;
  /** Direction a new debt starts with. */
  direction: DebtDirection;
  /** Names to suggest. */
  people: string[];
  today: string;
}

interface DebtDialogProps extends DebtFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DebtDialog({ open, onOpenChange, ...form }: DebtDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{form.item ? "Sửa khoản nợ" : "Thêm khoản nợ"}</DialogTitle>
        </DialogHeader>
        <DebtForm
          key={form.item?.id ?? "new"}
          {...form}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function DebtForm({
  item,
  direction: startDirection,
  people,
  today,
  onClose,
}: DebtFormProps & { onClose: () => void }) {
  const fieldId = useId();
  const { pending, run } = useAction();
  const [direction, setDirection] = useState(item?.direction ?? startDirection);
  const [amount, setAmount] = useState<number | "">(item?.amount ?? "");
  const [person, setPerson] = useState(item?.person ?? "");
  const [usesWallet, setUsesWallet] = useState(item ? item.walletId !== null : true);
  // "" means "use the default wallet".
  const [walletId, setWalletId] = useState(item?.walletId ?? "");
  // null means today, also when the day changes while the form is open.
  const [pickedDate, setDate] = useState(item?.date ?? null);
  const date = pickedDate ?? today;
  const [dueDate, setDueDate] = useState(item?.dueDate ?? null);
  const [note, setNote] = useState(item?.note ?? "");

  const walletsQuery = useQuery({ queryKey: ["wallets"], queryFn: () => listWallets(false) });
  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const defaultWallet = useDefaultWallet(wallets);
  const effectiveWalletId = walletId || defaultWallet;
  const options = wallets.map((wallet) => ({
    id: wallet.id,
    name: `${wallet.name} · ${formatVnd(wallet.currentBalance)}`,
  }));
  // An archived wallet stays the choice of a debt that already has it.
  if (item?.walletId && !wallets.some((wallet) => wallet.id === item.walletId)) {
    options.unshift({ id: item.walletId, name: walletLabel(item) });
  }

  const lending = direction === "lend";
  const personLabel = lending ? "Người vay" : "Người cho vay";
  const futureDate = date > today;
  const earlyDue = dueDate !== null && dueDate < date;

  async function onSubmit() {
    const fields = {
      person,
      amount: parseAmountInput(amount),
      date,
      dueDate,
      walletId: usesWallet ? effectiveWalletId : null,
      note,
    };
    const saved = await run(
      () =>
        item
          ? updateDebtAction({ ...fields, id: item.id, paidAmount: item.paidAmount })
          : createDebtAction({ ...fields, direction }),
      "Đã lưu khoản nợ",
    );
    if (saved) {
      if (usesWallet && wallets.some((wallet) => wallet.id === effectiveWalletId)) {
        rememberLastWallet(effectiveWalletId);
      }
      onClose();
    }
  }

  return (
    <>
      <Tabs value={direction} onValueChange={(value) => setDirection(value as DebtDirection)}>
        <TabsList className="w-full" aria-label="Chiều vay">
          <TabsTrigger value="lend" disabled={item !== null}>
            Mình cho vay
          </TabsTrigger>
          <TabsTrigger value="borrow" disabled={item !== null}>
            Mình đi vay
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid grid-cols-1 gap-3">
        <Field label="Số tiền">
          <AmountInput
            value={amount}
            onChange={setAmount}
            ariaLabel="Số tiền"
            inputClassName="text-lg font-semibold md:text-lg"
          />
          {item && item.paidAmount > 0 ? (
            <p className="text-xs text-muted-foreground">Đã trả {formatVnd(item.paidAmount)}</p>
          ) : null}
        </Field>
        <Field label={personLabel}>
          <Input
            value={person}
            maxLength={60}
            autoComplete="off"
            list={`${fieldId}-people`}
            aria-label={personLabel}
            onChange={(event) => setPerson(event.target.value)}
          />
          <datalist id={`${fieldId}-people`}>
            {people.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-3.5">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <Label
              htmlFor={`${fieldId}-wallet`}
              className="flex-1 flex-col items-start gap-0.5 leading-5"
            >
              <span>{lending ? "Lấy tiền từ ví" : "Cộng tiền vào ví"}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {!usesWallet
                  ? "Đang tắt: chỉ ghi nhớ, số dư ví không đổi"
                  : item
                    ? "Số dư ví được tính lại khi lưu"
                    : `${lending ? "Trừ" : "Cộng"} số dư ví ngay khi lưu`}
              </span>
            </Label>
            <Switch
              id={`${fieldId}-wallet`}
              checked={usesWallet}
              onCheckedChange={setUsesWallet}
            />
          </div>
          {usesWallet ? (
            <WalletSelect
              label="Ví"
              value={effectiveWalletId}
              onChange={setWalletId}
              wallets={options}
            />
          ) : null}
        </div>
        <div className="grid grid-cols-2 items-start gap-3">
          <Field label="Ngày vay">
            <DatePicker
              label="Ngày vay"
              className="px-3"
              value={keyToLocalDate(date)}
              onChange={(value) => setDate(localDateToKey(value))}
            />
            {futureDate ? (
              <p className="text-xs text-destructive">Ngày vay không được sau hôm nay</p>
            ) : null}
          </Field>
          <Field label="Hẹn trả">
            <div className="relative">
              <DatePicker
                label="Hẹn trả"
                placeholder="Không hẹn"
                className="px-3"
                value={dueDate ? keyToLocalDate(dueDate) : null}
                onChange={(value) => setDueDate(localDateToKey(value))}
              />
              {dueDate ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute top-1/2 right-0 -translate-y-1/2 text-muted-foreground active:not-aria-[haspopup]:-translate-y-1/2"
                  aria-label="Bỏ ngày hẹn trả"
                  onClick={() => setDueDate(null)}
                >
                  <X className="size-4" />
                </Button>
              ) : null}
            </div>
            {earlyDue ? (
              <p className="text-xs text-destructive">Ngày hẹn trả không được trước ngày vay</p>
            ) : null}
          </Field>
        </div>
        <Field label="Ghi chú">
          <Input
            value={note}
            maxLength={200}
            placeholder="Không bắt buộc"
            aria-label="Ghi chú"
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Hủy
        </Button>
        <Button onClick={onSubmit} disabled={pending || futureDate || earlyDue}>
          {pending ? "Đang lưu..." : "Lưu"}
        </Button>
      </DialogFooter>
    </>
  );
}
