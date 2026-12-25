"use client";

import { format } from "date-fns";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { AmountInput } from "@/components/amount-input";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import { ImageUpload } from "@/components/image-upload";
import {
  ReceiptExtractButton,
  useReceiptExtraction,
  type ReceiptFill,
} from "@/components/transactions/receipt-extract-button";
import { undoFill } from "@/lib/receipt-ocr";
import { toast } from "sonner";
import { formatVnd } from "@/lib/format";
import { AutoBadge } from "@/components/transactions/transaction-single-form";
import { applyDatePart } from "@/components/time-input";
import type { BulkRow } from "@/lib/bulk-rows";
import {
  categoryKindMatches,
  hintFor,
  nextCategoryState,
  type CategoryHints,
} from "@/lib/category-hint";
import { toVnDateKey } from "@/lib/date-range";
import { cn } from "@/lib/utils";
import type { CategoryClient, WalletClient } from "@/types";

interface TransactionBulkRowProps {
  row: BulkRow;
  error?: string;
  categories: CategoryClient[];
  wallets: WalletClient[];
  hints: CategoryHints | undefined;
  defaultDate: Date;
  onChange: (
    patch: Partial<BulkRow> | ((row: BulkRow) => Partial<BulkRow>),
  ) => void;
  onRemove: () => void;
  onEnterLast?: () => void;
  amountRef?: React.Ref<HTMLInputElement>;
}

export const BULK_GRID =
  "md:grid md:grid-cols-[6.5rem_8.5rem_minmax(9rem,1fr)_8.5rem_minmax(8rem,1fr)_5.5rem_7rem_2rem] md:items-center md:gap-2";

export function TransactionBulkRow({
  row,
  error,
  categories,
  wallets,
  hints,
  defaultDate,
  onChange,
  onRemove,
  onEnterLast,
  amountRef,
}: TransactionBulkRowProps) {
  const kindCategories = categories.filter((item) => item.kind === row.type);

  function hintPatch(
    type: BulkRow["type"],
    amount: BulkRow["amount"],
  ): Pick<BulkRow, "categoryId" | "categorySource"> {
    const next = nextCategoryState({
      hint: hintFor(hints, type, amount),
      categoryId: row.categoryId,
      source: row.categorySource,
      categoryKindMatches: categoryKindMatches(categories, row.categoryId, type),
    });
    return { categoryId: next.categoryId, categorySource: next.source };
  }

  function applyExtraction(fill: ReceiptFill) {
    const type = fill.income ? "income" : row.type;
    const previous = {
      type: row.type,
      amount: row.amount,
      categoryId: row.categoryId,
      categorySource: row.categorySource,
      occurredAt: row.occurredAt,
      dateTouched: row.dateTouched,
      note: row.note,
    };
    const applied = {
      type,
      amount: fill.amount as BulkRow["amount"],
      ...(type === (fill.income ? "income" : "expense") && fill.categoryId
        ? // Treated as the user's choice so later amount edits keep it.
          { categoryId: fill.categoryId, categorySource: "user" as const }
        : hintPatch(type, fill.amount)),
      ...(fill.occurredAt
        ? { occurredAt: new Date(fill.occurredAt), dateTouched: true }
        : { occurredAt: row.occurredAt, dateTouched: row.dateTouched }),
      note: row.note.trim() ? row.note : fill.note,
    };
    onChange(applied);
    toast.success(`Đã điền ${formatVnd(fill.amount)} từ ${fill.count} hoá đơn`, {
      // One toast per row: a new read replaces the older undo.
      id: `receipt-ocr-fill-${row.key}`,
      action: {
        label: "Hoàn tác",
        onClick: () =>
          onChange((current) =>
            undoFill(current, applied, previous, [
              ["type", "categoryId", "categorySource"],
              ["occurredAt", "dateTouched"],
            ]),
          ),
      },
    });
  }

  const extraction = useReceiptExtraction(applyExtraction);

  const sameDay = toVnDateKey(row.occurredAt) === toVnDateKey(defaultDate);

  return (
    <div
      data-paste-scope
      className={cn(
        "grid grid-cols-1 gap-2 rounded-xl border bg-card p-3 md:bg-transparent md:rounded-none md:border-0 md:border-b md:p-0 md:py-2",
        BULK_GRID,
        error && "border-destructive bg-destructive/5 md:border-destructive",
      )}
    >
      <div className="flex h-11 rounded-full bg-muted p-0.5" role="group" aria-label="Loại">
        {(["expense", "income"] as const).map((type) => (
          <button
            key={type}
            type="button"
            className={cn(
              "flex-1 rounded-full px-1.5 text-xs font-medium",
              row.type === type
                ? type === "expense"
                  ? "bg-expense-soft font-semibold text-expense"
                  : "bg-income-soft font-semibold text-income"
                : "text-muted-foreground",
            )}
            onClick={() =>
              row.type !== type &&
              onChange({ type, ...hintPatch(type, row.amount) })
            }
          >
            {type === "expense" ? "Chi" : "Thu"}
          </button>
        ))}
      </div>
      <AmountInput
        ref={amountRef}
        value={row.amount}
        placeholder="Số tiền"
        onChange={(amount) =>
          onChange({ amount, ...hintPatch(row.type, amount) })
        }
      />
      <div className="flex items-center gap-1.5">
        <div className="min-w-0 flex-1">
          <CategoryTreeSelect
            categories={kindCategories}
            value={row.categoryId}
            onChange={(categoryId) =>
              onChange({ categoryId, categorySource: "user" })
            }
          />
        </div>
        {row.categorySource === "auto" ? <AutoBadge /> : null}
      </div>
      <Select
        value={row.walletId}
        onValueChange={(walletId) => onChange({ walletId, walletTouched: true })}
      >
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
      <Input
        value={row.note}
        placeholder="Ghi chú"
        onChange={(event) => onChange({ note: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onEnterLast) {
            event.preventDefault();
            onEnterLast();
          }
        }}
      />
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className={cn("w-full px-2 text-[0.8125rem] font-normal", !sameDay && "text-warning")}
          >
            {sameDay ? "Ngày chung" : format(row.occurredAt, "dd/MM")}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={row.occurredAt}
            onSelect={(date) =>
              date &&
              onChange({
                occurredAt: applyDatePart(row.occurredAt, date),
                dateTouched: true,
              })
            }
          />
        </PopoverContent>
      </Popover>
      <ImageUpload
        size="compact"
        pasteScope="container"
        value={row.receipts}
        onChange={(receipts) => onChange({ receipts })}
        onUploadingChange={(uploading) => onChange({ uploading })}
        footer={
          row.receipts.length === 0 ? null : (
            <ReceiptExtractButton
              loading={extraction.loading}
              disabled={row.uploading}
              onClick={() => extraction.read(row.receipts)}
            />
          )
        }
      />
      {extraction.dialog}
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label="Xoá dòng"
        onClick={onRemove}
      >
        <X className="size-4" />
      </Button>
      {error ? (
        <p className="text-xs text-destructive md:col-span-full">{error}</p>
      ) : null}
    </div>
  );
}
