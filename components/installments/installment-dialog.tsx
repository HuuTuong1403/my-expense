"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listCategories } from "@/actions/categories";
import { createInstallmentAction, updateInstallmentAction } from "@/actions/installments";
import { listWallets } from "@/actions/wallets";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import { DatePicker } from "@/components/date-picker";
import { formatDateKey } from "@/components/installments/use-installments";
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
import { useAction } from "@/components/use-action";
import { keyToLocalDate, localDateToKey } from "@/lib/date-range";
import { formatVnd } from "@/lib/format";
import {
  INSTALLMENT_CATEGORY,
  MAX_MONTHS,
  MIN_MONTHS,
  MONTH_PRESETS,
  elapsedPeriods,
  endDateOf,
  paymentOf,
} from "@/lib/installment";
import { findCategoryByName } from "@/lib/receipt-ocr";
import type { InstallmentClient } from "@/types";

const OTHER = "other";

interface InstallmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: InstallmentClient | null;
  today: string;
}

export function InstallmentDialog({ open, onOpenChange, item, today }: InstallmentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{item ? "Sửa khoản trả góp" : "Thêm khoản trả góp"}</DialogTitle>
        </DialogHeader>
        <InstallmentForm
          key={item?.id ?? "new"}
          item={item}
          today={today}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function InstallmentForm({
  item,
  today,
  onClose,
}: {
  item: InstallmentClient | null;
  today: string;
  onClose: () => void;
}) {
  const { pending, run } = useAction();
  const [name, setName] = useState(item?.name ?? "");
  const [totalAmount, setTotalAmount] = useState<number | "">(item?.totalAmount ?? "");
  const [monthsText, setMonthsText] = useState(String(item?.months ?? 12));
  const [otherMonths, setOtherMonths] = useState(
    item !== null && !MONTH_PRESETS.includes(item.months),
  );
  const [startDate, setStartDate] = useState(item?.startDate ?? today);
  const [monthlyFee, setMonthlyFee] = useState<number | "">(item?.monthlyFee || "");
  // null means "follow the start date" until the user types a count.
  const [paidText, setPaidText] = useState<string | null>(item ? String(item.paidCount) : null);
  // "" means "use the default" when creating.
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? "");
  const [walletId, setWalletId] = useState(item?.walletId ?? "");

  const walletsQuery = useQuery({ queryKey: ["wallets"], queryFn: () => listWallets(false) });
  const categoriesQuery = useQuery({ queryKey: ["categories"], queryFn: listCategories });
  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const categories = useMemo(
    () => (categoriesQuery.data ?? []).filter((category) => category.kind === "expense"),
    [categoriesQuery.data],
  );
  const defaultWallet = useDefaultWallet(wallets);
  const effectiveWalletId = walletId || (item ? "" : defaultWallet);
  const defaultCategory = findCategoryByName(categories, INSTALLMENT_CATEGORY.name);
  const effectiveCategoryId = categoryId || (item ? "" : (defaultCategory?.id ?? ""));

  const settled = item !== null && item.settledDate !== null;
  const shapeLocked = settled || Boolean(item?.locked);

  const months = Number(monthsText);
  const validMonths = Number.isInteger(months) && months >= MIN_MONTHS && months <= MAX_MONTHS;
  const plan = {
    totalAmount: parseAmountInput(totalAmount),
    months,
    monthlyFee: parseAmountInput(monthlyFee),
    startDate,
  };
  const firstPayment = validMonths ? paymentOf(plan, 1) : 0;
  const lastPayment = validMonths ? paymentOf(plan, months) : 0;

  const showPaid = item !== null || startDate < today;
  const elapsed = validMonths ? Math.min(elapsedPeriods(startDate, months, today), months - 1) : 0;
  const paidValue = paidText ?? String(elapsed);

  async function onSubmit() {
    const fields = {
      ...plan,
      name,
      // An emptied field must not be read as 0.
      paidCount: showPaid ? (paidValue === "" ? undefined : paidValue) : 0,
      categoryId: effectiveCategoryId,
      walletId: effectiveWalletId,
    };
    const saved = await run(
      () =>
        item
          ? updateInstallmentAction({
              ...fields,
              id: item.id,
              previousPaidCount: item.paidCount,
            })
          : createInstallmentAction(fields),
      "Đã lưu khoản trả góp",
    );
    if (saved) {
      onClose();
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3">
        <Field label="Tên">
          <Input
            value={name}
            maxLength={80}
            placeholder="Điện thoại"
            aria-label="Tên"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Tổng tiền trả góp">
          {shapeLocked ? (
            <Input disabled value={formatVnd(plan.totalAmount)} aria-label="Tổng tiền trả góp" />
          ) : (
            <AmountInput
              value={totalAmount}
              onChange={setTotalAmount}
              ariaLabel="Tổng tiền trả góp"
            />
          )}
          {validMonths && plan.totalAmount >= months ? (
            <p className="text-xs text-muted-foreground">
              {formatVnd(firstPayment)} × {months} kỳ
              {lastPayment !== firstPayment ? `, kỳ cuối ${formatVnd(lastPayment)}` : ""}
            </p>
          ) : null}
        </Field>
        <Field label="Số tháng">
          <Tabs
            value={otherMonths ? OTHER : monthsText}
            onValueChange={(value) => {
              setOtherMonths(value === OTHER);
              if (value !== OTHER) {
                setMonthsText(value);
              }
            }}
          >
            <TabsList className="w-full" aria-label="Số tháng">
              {MONTH_PRESETS.map((preset) => (
                <TabsTrigger
                  key={preset}
                  value={String(preset)}
                  disabled={shapeLocked}
                  className="px-0"
                >
                  {preset}
                </TabsTrigger>
              ))}
              <TabsTrigger value={OTHER} disabled={shapeLocked} className="px-0">
                Khác
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {otherMonths ? (
            <Input
              type="number"
              inputMode="numeric"
              min={MIN_MONTHS}
              max={MAX_MONTHS}
              value={monthsText}
              disabled={shapeLocked}
              aria-label="Số tháng khác"
              aria-invalid={!validMonths || undefined}
              onChange={(event) => setMonthsText(event.target.value)}
            />
          ) : null}
          {!validMonths ? (
            <p className="text-xs text-destructive">
              Số tháng từ {MIN_MONTHS} đến {MAX_MONTHS}
            </p>
          ) : null}
        </Field>
        <Field label="Ngày bắt đầu">
          {shapeLocked ? (
            <Input disabled value={formatDateKey(startDate)} aria-label="Ngày bắt đầu" />
          ) : (
            <DatePicker
              value={keyToLocalDate(startDate)}
              onChange={(value) => setStartDate(localDateToKey(value))}
            />
          )}
          {validMonths ? (
            <p className="text-xs text-muted-foreground">
              Kết thúc {formatDateKey(endDateOf(startDate, months))}
            </p>
          ) : null}
        </Field>
        {shapeLocked ? (
          <p className="text-xs text-warning">
            {settled
              ? "Khoản đã tất toán, hãy mở lại trước khi sửa số tiền hoặc số kỳ."
              : "Khoản đã có giao dịch nên không đổi được số tiền, số tháng và ngày bắt đầu."}
          </p>
        ) : null}
        <Field label="Phí/lãi mỗi tháng (không bắt buộc)">
          <AmountInput
            value={monthlyFee}
            onChange={setMonthlyFee}
            ariaLabel="Phí/lãi mỗi tháng"
          />
        </Field>
        {showPaid ? (
          <div className="flex items-center gap-2 text-sm font-medium">
            <span>Đã trả</span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={validMonths ? months : MAX_MONTHS}
              value={paidValue}
              disabled={settled}
              aria-label="Số kỳ đã trả"
              className="w-20 text-center"
              onChange={(event) => setPaidText(event.target.value)}
            />
            <span>kỳ</span>
          </div>
        ) : null}
        <Field label="Danh mục">
          <CategoryTreeSelect
            categories={categories}
            value={effectiveCategoryId}
            onChange={setCategoryId}
          />
        </Field>
        <WalletSelect
          label="Tài khoản / Ví"
          value={effectiveWalletId}
          onChange={setWalletId}
          wallets={wallets}
        />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Hủy
        </Button>
        <Button onClick={onSubmit} disabled={pending}>
          {pending ? "Đang lưu..." : "Lưu"}
        </Button>
      </DialogFooter>
    </>
  );
}
