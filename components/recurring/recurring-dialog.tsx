"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listCategories } from "@/actions/categories";
import { createRecurringAction, updateRecurringAction } from "@/actions/recurring";
import { listWallets } from "@/actions/wallets";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import { DatePicker } from "@/components/date-picker";
import { useRecurringAction } from "@/components/recurring/use-recurring-action";
import {
  Field,
  WalletSelect,
  isNestedOverlay,
} from "@/components/transactions/transaction-single-form";
import { useDefaultWallet } from "@/components/transactions/use-default-wallet";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { keyToLocalDate, localDateToKey } from "@/lib/date-range";
import { describeSchedule } from "@/lib/recurrence";
import type {
  CategoryKind,
  RecurringFrequency,
  RecurringMode,
  RecurringRuleClient,
} from "@/types";

interface RecurringDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rule: RecurringRuleClient | null;
  today: string;
}

export function RecurringDialog({ open, onOpenChange, rule, today }: RecurringDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{rule ? "Sửa khoản định kỳ" : "Thêm khoản định kỳ"}</DialogTitle>
        </DialogHeader>
        <RecurringForm
          key={rule?.id ?? "new"}
          rule={rule}
          today={today}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function RecurringForm({
  rule,
  today,
  onClose,
}: {
  rule: RecurringRuleClient | null;
  today: string;
  onClose: () => void;
}) {
  const { pending, run } = useRecurringAction();
  const [type, setType] = useState<CategoryKind>(rule?.type ?? "expense");
  const [name, setName] = useState(rule?.name ?? "");
  const [amount, setAmount] = useState<number | "">(rule?.amount ?? "");
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? "");
  // "" means "use the default wallet" when creating.
  const [walletId, setWalletId] = useState(rule?.walletId ?? "");
  const [frequency, setFrequency] = useState<RecurringFrequency>(rule?.frequency ?? "month");
  const [date, setDate] = useState(rule?.nextDate ?? today);
  const [mode, setMode] = useState<RecurringMode>(rule?.mode ?? "auto");

  const walletsQuery = useQuery({ queryKey: ["wallets"], queryFn: () => listWallets(false) });
  const categoriesQuery = useQuery({ queryKey: ["categories"], queryFn: listCategories });
  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const categories = useMemo(
    () => (categoriesQuery.data ?? []).filter((item) => item.kind === type),
    [categoriesQuery.data, type],
  );
  const defaultWallet = useDefaultWallet(wallets);
  const effectiveWalletId = walletId || (rule ? "" : defaultWallet);

  // An unchanged schedule keeps its anchor: the 31st stays the 31st even when
  // the next period is the 28th.
  const rescheduled = !rule || frequency !== rule.frequency || date !== rule.nextDate;
  const schedule = describeSchedule(frequency, rescheduled ? date : rule.startDate);
  const waiting =
    rule && mode === "auto" && rule.mode === "confirm" && !rescheduled ? rule.pendingCount : 0;

  async function onSubmit() {
    const fields = {
      type,
      name,
      amount: parseAmountInput(amount),
      categoryId,
      walletId: effectiveWalletId,
      frequency,
      mode,
    };
    const saved = await run(
      () =>
        rule
          ? updateRecurringAction({
              ...fields,
              id: rule.id,
              nextDate: date,
              previousNextDate: rule.nextDate,
            })
          : createRecurringAction({ ...fields, startDate: date }),
      (data) => {
        const created = data?.created ?? 0;
        return created > 0 ? `Đã lưu và ghi ${created} giao dịch` : "Đã lưu khoản định kỳ";
      },
    );
    if (saved) {
      onClose();
    }
  }

  return (
    <>
      <Tabs
        value={type}
        onValueChange={(value) => {
          setType(value as CategoryKind);
          setCategoryId("");
        }}
      >
        <TabsList className="w-full">
          <TabsTrigger value="expense">Chi tiêu</TabsTrigger>
          <TabsTrigger value="income">Thu nhập</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid gap-3">
        <Field label="Tên">
          <Input
            value={name}
            maxLength={80}
            placeholder={type === "income" ? "Lương" : "Tiền nhà"}
            aria-label="Tên"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Số tiền">
          <AmountInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="Danh mục">
          <CategoryTreeSelect categories={categories} value={categoryId} onChange={setCategoryId} />
        </Field>
        <WalletSelect
          label="Tài khoản / Ví"
          value={effectiveWalletId}
          onChange={setWalletId}
          wallets={wallets}
        />
        <Field label="Lặp lại">
          <Tabs
            value={frequency}
            onValueChange={(value) => setFrequency(value as RecurringFrequency)}
          >
            <TabsList className="w-full">
              <TabsTrigger value="week">Tuần</TabsTrigger>
              <TabsTrigger value="month">Tháng</TabsTrigger>
              <TabsTrigger value="year">Năm</TabsTrigger>
            </TabsList>
          </Tabs>
        </Field>
        <Field label={rule ? "Kỳ tiếp theo" : "Ngày ghi đầu tiên"}>
          <DatePicker
            value={keyToLocalDate(date)}
            onChange={(value) => setDate(localDateToKey(value))}
          />
          <p className="text-xs text-muted-foreground">{schedule}</p>
        </Field>
        <Field label="Khi đến hạn">
          <Tabs value={mode} onValueChange={(value) => setMode(value as RecurringMode)}>
            <TabsList className="w-full">
              <TabsTrigger value="confirm">Nhắc để xác nhận</TabsTrigger>
              <TabsTrigger value="auto">Tự ghi</TabsTrigger>
            </TabsList>
          </Tabs>
          {waiting > 0 ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {waiting} kỳ đang chờ sẽ được ghi ngay khi lưu.
            </p>
          ) : null}
        </Field>
      </div>
      <DialogFooter>
        <Button variant="outline" className="h-11 md:h-8" onClick={onClose}>
          Hủy
        </Button>
        <Button className="h-11 md:h-8" onClick={onSubmit} disabled={pending}>
          {pending ? "Đang lưu..." : "Lưu"}
        </Button>
      </DialogFooter>
    </>
  );
}
