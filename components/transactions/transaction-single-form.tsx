"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { listWallets } from "@/actions/wallets";
import { listCategories } from "@/actions/categories";
import {
  createTransactionAction,
  updateTransactionAction,
} from "@/actions/transactions";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { DatePicker } from "@/components/date-picker";
import { ImageUpload } from "@/components/image-upload";
import { formatVnd } from "@/lib/format";
import {
  ReceiptExtractButton,
  useReceiptExtraction,
  type ReceiptFill,
} from "@/components/transactions/receipt-extract-button";
import { undoFill } from "@/lib/receipt-ocr";
import {
  TimeInput,
  applyDatePart,
  applyTimePart,
  formatTime24,
} from "@/components/time-input";
import {
  rememberLastWallet,
  useDefaultWallet,
} from "@/components/transactions/use-default-wallet";
import { useCategoryHints } from "@/components/transactions/use-category-hint";
import {
  categoryKindMatches,
  hintFor,
  nextCategoryState,
  type CategorySource,
} from "@/lib/category-hint";
import type { ReceiptImage } from "@/lib/receipt-image";
import type { TransactionClient, TransactionType } from "@/types";

interface TransactionSingleFormProps {
  transaction?: TransactionClient | null;
  onDone: () => void;
  onCancel: () => void;
}

export function TransactionSingleForm({
  transaction,
  onDone,
  onCancel,
}: TransactionSingleFormProps) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<TransactionType>(
    transaction?.type ?? "expense",
  );
  const [amount, setAmount] = useState<number | "">(
    transaction ? transaction.amount : "",
  );
  // "" means "use the default wallet" when creating.
  const [walletId, setWalletId] = useState(transaction?.walletId ?? "");
  const [fromWalletId, setFromWalletId] = useState(
    transaction?.fromWalletId ?? "",
  );
  const [toWalletId, setToWalletId] = useState(transaction?.toWalletId ?? "");
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? "");
  const [categorySource, setCategorySource] = useState<CategorySource>(
    transaction?.categoryId ? "user" : null,
  );
  const [occurredAt, setOccurredAt] = useState(
    () => new Date(transaction?.occurredAt ?? Date.now()),
  );
  const [note, setNote] = useState(transaction?.note ?? "");
  const [receipts, setReceipts] = useState<ReceiptImage[]>(
    () => transaction?.receipts ?? [],
  );
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);

  const walletsQuery = useQuery({
    queryKey: ["wallets"],
    queryFn: () => listWallets(false),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });
  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const allCategories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const hints = useCategoryHints();
  const defaultWallet = useDefaultWallet(wallets);
  const isEdit = Boolean(transaction);
  const effectiveWalletId = walletId || (isEdit ? "" : defaultWallet);
  const effectiveFromWalletId = fromWalletId || (isEdit ? "" : defaultWallet);

  const categories = useMemo(
    () =>
      allCategories.filter(
        (item) => item.kind === (type === "income" ? "income" : "expense"),
      ),
    [allCategories, type],
  );

  // Latest values for the undo toast, which runs after later edits.
  const fillFields = { type, amount, occurredAt, note, categoryId, categorySource };
  const fillFieldsRef = useRef(fillFields);
  useEffect(() => {
    fillFieldsRef.current = fillFields;
  });

  function applyExtraction(fill: ReceiptFill) {
    const previous = fillFields;
    // Money received turns an expense into income; a wallet transfer stays.
    const nextType: TransactionType =
      fill.income && type === "expense" ? "income" : type;
    if (nextType !== type) {
      setType(nextType);
    }
    // A transfer screenshot picks its category as if the user chose it, so
    // later amount edits do not swap it for a hint.
    const transferCategory =
      nextType === (fill.income ? "income" : "expense") && fill.categoryId
        ? { categoryId: fill.categoryId, source: "user" as const }
        : null;
    if (transferCategory) {
      setCategoryId(transferCategory.categoryId);
      setCategorySource(transferCategory.source);
    }
    const nextCategory = transferCategory ?? applyHint(nextType, fill.amount);
    const applied = {
      type: nextType,
      amount: fill.amount as number | "",
      occurredAt: fill.occurredAt ? new Date(fill.occurredAt) : occurredAt,
      note: note.trim() === "" ? fill.note : note,
      categoryId: nextCategory?.categoryId ?? categoryId,
      categorySource: nextCategory?.source ?? categorySource,
    };
    setAmount(applied.amount);
    setOccurredAt(applied.occurredAt);
    setNote(applied.note);
    toast.success(`Đã điền ${formatVnd(fill.amount)} từ ${fill.count} hoá đơn`, {
      // A new read replaces the previous toast and its (older) undo.
      id: "receipt-ocr-fill",
      action: {
        label: "Hoàn tác",
        onClick: () => {
          const patch = undoFill(fillFieldsRef.current, applied, previous, [
            ["type", "categoryId", "categorySource"],
          ]);
          if ("type" in patch) setType(previous.type);
          if ("amount" in patch) setAmount(previous.amount);
          if ("occurredAt" in patch) setOccurredAt(previous.occurredAt);
          if ("note" in patch) setNote(previous.note);
          if ("categoryId" in patch) {
            setCategoryId(previous.categoryId);
            setCategorySource(previous.categorySource);
          }
        },
      },
    });
  }

  const extraction = useReceiptExtraction(applyExtraction);

  function applyHint(nextType: TransactionType, nextAmount: number | "") {
    if (nextType === "transfer") {
      return null;
    }
    const next = nextCategoryState({
      hint: hintFor(hints, nextType, nextAmount),
      categoryId,
      source: categorySource,
      categoryKindMatches: categoryKindMatches(
        allCategories,
        categoryId,
        nextType,
      ),
    });
    setCategoryId(next.categoryId);
    setCategorySource(next.source);
    return next;
  }

  async function onSubmit() {
    setPending(true);
    const payload = {
      id: transaction?.id,
      type,
      amount: parseAmountInput(amount),
      walletId: type === "transfer" ? null : effectiveWalletId,
      fromWalletId: type === "transfer" ? effectiveFromWalletId : null,
      toWalletId: type === "transfer" ? toWalletId : null,
      categoryId: type === "transfer" ? null : categoryId,
      occurredAt: new Date(occurredAt).toISOString(),
      note,
      receipts,
    };
    const result = transaction
      ? await updateTransactionAction(payload)
      : await createTransactionAction(payload);
    if (!result.success) {
      setPending(false);
      toast.error(result.error);
      return;
    }
    rememberLastWallet(
      type === "transfer" ? effectiveFromWalletId : effectiveWalletId,
    );
    toast.success(transaction ? "Đã cập nhật giao dịch" : "Đã thêm giao dịch");
    await queryClient.invalidateQueries();
    onDone();
  }

  return (
    <>
      <Tabs
        value={type}
        onValueChange={(value) => {
          const nextType = value as TransactionType;
          setType(nextType);
          applyHint(nextType, amount);
        }}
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
          <AmountInput
            value={amount}
            onChange={(next) => {
              setAmount(next);
              applyHint(type, next);
            }}
          />
        </Field>
        {type === "transfer" ? (
          <>
            <WalletSelect
              label="Ví nguồn"
              value={effectiveFromWalletId}
              onChange={setFromWalletId}
              wallets={wallets}
            />
            <WalletSelect
              label="Ví đích"
              value={toWalletId}
              onChange={setToWalletId}
              wallets={wallets}
            />
          </>
        ) : (
          <>
            <WalletSelect
              label="Tài khoản / Ví"
              value={effectiveWalletId}
              onChange={setWalletId}
              wallets={wallets}
            />
            <Field
              label="Danh mục"
              adornment={categorySource === "auto" ? <AutoBadge /> : null}
            >
              <CategoryTreeSelect
                categories={categories}
                value={categoryId}
                onChange={(next) => {
                  setCategoryId(next);
                  setCategorySource("user");
                }}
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
          <ImageUpload
            value={receipts}
            onChange={setReceipts}
            onUploadingChange={setUploading}
            footer={
              type === "transfer" || receipts.length === 0 ? null : (
                <ReceiptExtractButton
                  loading={extraction.loading}
                  disabled={uploading}
                  onClick={() => extraction.read(receipts)}
                />
              )
            }
          />
          {extraction.dialog}
        </Field>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Hủy
        </Button>
        <Button onClick={onSubmit} disabled={pending || uploading}>
          {pending ? "Đang lưu..." : "Lưu"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function AutoBadge() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Sparkles className="size-3.5 text-amber-500" aria-label="Tự chọn theo số tiền" />
      </TooltipTrigger>
      <TooltipContent>Tự chọn theo số tiền</TooltipContent>
    </Tooltip>
  );
}

export function isNestedOverlay(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(
      target.closest("[data-slot=popover-content], [data-slot=select-content]"),
    )
  );
}

export function Field({
  label,
  adornment,
  children,
}: {
  label: string;
  adornment?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label className="flex items-center gap-1.5">
        {label}
        {adornment}
      </Label>
      {children}
    </div>
  );
}

export function WalletSelect({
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
