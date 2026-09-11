"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { listWallets } from "@/actions/wallets";
import { listCategories } from "@/actions/categories";
import {
  createTransactionAction,
  updateTransactionAction,
  uploadReceiptAction,
} from "@/actions/transactions";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { DatePicker } from "@/components/date-picker";
import {
  TimeInput,
  applyDatePart,
  applyTimePart,
  formatTime24,
} from "@/components/time-input";
import type { TransactionClient, TransactionType } from "@/types";

interface TransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction?: TransactionClient | null;
}

export function TransactionDialog({
  open,
  onOpenChange,
  transaction,
}: TransactionDialogProps) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<TransactionType>(
    transaction?.type ?? "expense",
  );
  const [amount, setAmount] = useState<number | "">(
    transaction ? transaction.amount : "",
  );
  const [walletId, setWalletId] = useState(transaction?.walletId ?? "");
  const [fromWalletId, setFromWalletId] = useState(
    transaction?.fromWalletId ?? "",
  );
  const [toWalletId, setToWalletId] = useState(transaction?.toWalletId ?? "");
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? "");
  const [occurredAt, setOccurredAt] = useState(
    () => new Date(transaction?.occurredAt ?? Date.now()),
  );
  const [note, setNote] = useState(transaction?.note ?? "");
  const [receiptPath, setReceiptPath] = useState(
    transaction?.receiptPath ?? null,
  );
  const [pending, setPending] = useState(false);

  const walletsQuery = useQuery({
    queryKey: ["wallets"],
    queryFn: () => listWallets(false),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    setType(transaction?.type ?? "expense");
    setAmount(transaction ? transaction.amount : "");
    setWalletId(transaction?.walletId ?? "");
    setFromWalletId(transaction?.fromWalletId ?? "");
    setToWalletId(transaction?.toWalletId ?? "");
    setCategoryId(transaction?.categoryId ?? "");
    setOccurredAt(new Date(transaction?.occurredAt ?? Date.now()));
    setNote(transaction?.note ?? "");
    setReceiptPath(transaction?.receiptPath ?? null);
  }, [open, transaction]);

  const categories = useMemo(() => {
    const all = categoriesQuery.data ?? [];
    return all.filter(
      (item) => item.kind === (type === "income" ? "income" : "expense"),
    );
  }, [categoriesQuery.data, type]);

  async function onSubmit() {
    setPending(true);
    const payload = {
      id: transaction?.id,
      type,
      amount: parseAmountInput(amount),
      walletId: type === "transfer" ? null : walletId,
      fromWalletId: type === "transfer" ? fromWalletId : null,
      toWalletId: type === "transfer" ? toWalletId : null,
      categoryId: type === "transfer" ? null : categoryId,
      occurredAt: new Date(occurredAt).toISOString(),
      note,
      receiptPath,
    };
    const result = transaction
      ? await updateTransactionAction(payload)
      : await createTransactionAction(payload);
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(transaction ? "Đã cập nhật giao dịch" : "Đã thêm giao dịch");
    await queryClient.invalidateQueries();
    onOpenChange(false);
  }

  async function onUpload(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const result = await uploadReceiptAction(formData);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    setReceiptPath(result.data?.receiptPath ?? null);
    toast.success("Đã đính kèm hóa đơn");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        onPointerDownOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {transaction ? "Sửa giao dịch" : "Thêm giao dịch"}
          </DialogTitle>
        </DialogHeader>
        <Tabs
          value={type}
          onValueChange={(value) => setType(value as TransactionType)}
        >
          <TabsList className="w-full">
            <TabsTrigger value="expense" className="flex-1">
              Chi tiêu
            </TabsTrigger>
            <TabsTrigger value="income" className="flex-1">
              Thu nhập
            </TabsTrigger>
            <TabsTrigger value="transfer" className="flex-1">
              Chuyển khoản
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="grid gap-3">
          <Field label="Số tiền">
            <AmountInput value={amount} onChange={setAmount} />
          </Field>
          {type === "transfer" ? (
            <>
              <WalletSelect
                label="Ví nguồn"
                value={fromWalletId}
                onChange={setFromWalletId}
                wallets={walletsQuery.data ?? []}
              />
              <WalletSelect
                label="Ví đích"
                value={toWalletId}
                onChange={setToWalletId}
                wallets={walletsQuery.data ?? []}
              />
            </>
          ) : (
            <>
              <WalletSelect
                label="Tài khoản / Ví"
                value={walletId}
                onChange={setWalletId}
                wallets={walletsQuery.data ?? []}
              />
              <Field label="Danh mục">
                <CategoryTreeSelect
                  categories={categories}
                  value={categoryId}
                  onChange={setCategoryId}
                />
              </Field>
            </>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
            <Field label="Ngày">
              <DatePicker
                value={occurredAt}
                onChange={(date) => setOccurredAt(applyDatePart(occurredAt, date))}
              />
            </Field>
            <Field label="Giờ">
              <TimeInput
                value={formatTime24(occurredAt)}
                onChange={(time) => setOccurredAt(applyTimePart(occurredAt, time))}
              />
            </Field>
          </div>
          <Field label="Ghi chú">
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
            />
          </Field>
          <Field label="Hóa đơn">
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void onUpload(file);
                }
              }}
            />
            {receiptPath ? (
              <p className="text-xs text-muted-foreground">
                Đã đính kèm ảnh hóa đơn
              </p>
            ) : null}
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button onClick={onSubmit} disabled={pending}>
            {pending ? "Đang lưu..." : "Lưu"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function isNestedOverlay(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(
      target.closest("[data-slot=popover-content], [data-slot=select-content]"),
    )
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function WalletSelect({
  label,
  value,
  onChange,
  wallets,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  wallets: { id: string; name: string }[];
}) {
  return (
    <Field label={label}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Chọn ví" />
        </SelectTrigger>
        <SelectContent>
          {wallets.map((wallet) => (
            <SelectItem key={wallet.id} value={wallet.id}>
              {wallet.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

