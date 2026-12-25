"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { listWallets } from "@/actions/wallets";
import { listCategories } from "@/actions/categories";
import { createTransactionsBulkAction } from "@/actions/transactions";
import { DatePicker } from "@/components/date-picker";
import {
  TimeInput,
  applyDatePart,
  applyTimePart,
  formatTime24,
} from "@/components/time-input";
import {
  BULK_GRID,
  TransactionBulkRow,
} from "@/components/transactions/transaction-bulk-row";
import {
  Field,
  WalletSelect,
} from "@/components/transactions/transaction-single-form";
import {
  rememberLastWallet,
  useDefaultWallet,
} from "@/components/transactions/use-default-wallet";
import { useCategoryHints } from "@/components/transactions/use-category-hint";
import {
  createRow,
  mapRowErrors,
  summarizeRows,
  toPayloads,
  type BulkRow,
} from "@/lib/bulk-rows";
import { formatVnd } from "@/lib/format";
import { BULK_MAX_ROWS } from "@/lib/validations/transaction";
import { cn } from "@/lib/utils";

const INITIAL_ROWS = 3;

interface TransactionBulkFormProps {
  onDone: () => void;
  onCancel: () => void;
}

export function TransactionBulkForm({ onDone, onCancel }: TransactionBulkFormProps) {
  const queryClient = useQueryClient();
  const [headerDate, setHeaderDate] = useState(() => new Date());
  const [headerWallet, setHeaderWallet] = useState("");
  const [rows, setRows] = useState<BulkRow[]>(() =>
    Array.from({ length: INITIAL_ROWS }, () =>
      createRow({ walletId: "", occurredAt: new Date() }),
    ),
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const focusKeyRef = useRef<string | null>(null);

  const walletsQuery = useQuery({
    queryKey: ["wallets"],
    queryFn: () => listWallets(false),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });
  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const hints = useCategoryHints();
  const defaultWallet = useDefaultWallet(wallets);
  const effectiveHeaderWallet = headerWallet || defaultWallet;

  // Rows follow the header until the user edits that field on the row.
  const resolvedRows = useMemo(
    () =>
      rows.map((row) => ({
        ...row,
        walletId: row.walletTouched ? row.walletId : effectiveHeaderWallet,
        occurredAt: row.dateTouched
          ? applyTimePart(row.occurredAt, formatTime24(headerDate))
          : headerDate,
      })),
    [rows, effectiveHeaderWallet, headerDate],
  );
  const summary = summarizeRows(resolvedRows);
  const anyUploading = rows.some((row) => row.uploading);

  function updateRow(
    key: string,
    patch: Partial<BulkRow> | ((row: BulkRow) => Partial<BulkRow>),
  ) {
    setRows((current) =>
      current.map((row) =>
        row.key === key
          ? { ...row, ...(typeof patch === "function" ? patch(row) : patch) }
          : row,
      ),
    );
  }

  function addRow() {
    if (rows.length >= BULK_MAX_ROWS) {
      return;
    }
    const row = createRow({ walletId: "", occurredAt: headerDate });
    focusKeyRef.current = row.key;
    setRows((current) => [...current, row]);
  }

  function removeRow(key: string) {
    setErrors({});
    setRows((current) =>
      current.length > 1 ? current.filter((row) => row.key !== key) : current,
    );
  }

  async function onSave() {
    const { payloads, indexMap } = toPayloads(resolvedRows);
    if (payloads.length === 0) {
      return;
    }
    setSaving(true);
    const result = await createTransactionsBulkAction({ rows: payloads });
    if (!result.success) {
      setSaving(false);
      setErrors(
        "rowErrors" in result && result.rowErrors
          ? mapRowErrors(result.rowErrors, indexMap)
          : {},
      );
      toast.error(result.error);
      return;
    }
    const last = resolvedRows[indexMap[indexMap.length - 1]];
    rememberLastWallet(last?.walletId ?? "");
    toast.success(`Đã thêm ${result.data.created} giao dịch`);
    await queryClient.invalidateQueries();
    onDone();
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <Field label="Ngày chung">
          <DatePicker
            value={headerDate}
            onChange={(date) => setHeaderDate(applyDatePart(headerDate, date))}
          />
        </Field>
        <Field label="Giờ">
          <TimeInput
            value={formatTime24(headerDate)}
            onChange={(time) => setHeaderDate(applyTimePart(headerDate, time))}
          />
        </Field>
        <WalletSelect
          label="Ví mặc định"
          value={effectiveHeaderWallet}
          onChange={setHeaderWallet}
          wallets={wallets}
        />
      </div>

      <div className="grid grid-cols-1 gap-2 md:gap-0">
        <div
          className={cn(
            "hidden border-b pb-1 text-xs font-medium text-muted-foreground",
            BULK_GRID,
          )}
        >
          <span>Loại</span>
          <span>Số tiền</span>
          <span>Danh mục</span>
          <span>Ví</span>
          <span>Ghi chú</span>
          <span>Ngày</span>
          <span>Ảnh</span>
          <span />
        </div>
        {resolvedRows.map((row, index) => (
          <TransactionBulkRow
            key={row.key}
            row={row}
            error={errors[index]}
            categories={categories}
            wallets={wallets}
            hints={hints}
            defaultDate={headerDate}
            onChange={(patch) => {
              if (errors[index]) {
                setErrors((current) => {
                  const next = { ...current };
                  delete next[index];
                  return next;
                });
              }
              updateRow(row.key, patch);
            }}
            onRemove={() => removeRow(row.key)}
            onEnterLast={index === rows.length - 1 ? addRow : undefined}
            amountRef={(element) => {
              if (element && focusKeyRef.current === row.key) {
                focusKeyRef.current = null;
                element.focus();
              }
            }}
          />
        ))}
      </div>

      {rows.length < BULK_MAX_ROWS ? (
        <Button type="button" variant="outline" size="sm" onClick={addRow}>
          <Plus className="size-4" />
          Thêm dòng
        </Button>
      ) : null}

      <DialogFooter className="items-center gap-3 sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {summary.count} dòng · Chi: {formatVnd(summary.expense)} · Thu:{" "}
          {formatVnd(summary.income)}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel}>
            Hủy
          </Button>
          <Button
            onClick={onSave}
            disabled={summary.count === 0 || saving || anyUploading}
          >
            {saving ? "Đang lưu..." : `Lưu ${summary.count} giao dịch`}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
