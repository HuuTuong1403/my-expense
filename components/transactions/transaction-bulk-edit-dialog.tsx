"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { listCategories } from "@/actions/categories";
import { bulkUpdateTransactionsAction } from "@/actions/transactions";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import { DatePicker } from "@/components/date-picker";
import { isNestedOverlay } from "@/components/transactions/transaction-single-form";
import { cn } from "@/lib/utils";
import type { TransactionClient } from "@/types";

interface TransactionBulkEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Every selected id (may include rows not loaded in the list). */
  ids: string[];
  /** The selected rows that are loaded, used for the summary and kind check. */
  transactions: TransactionClient[];
  onDone: () => void;
}

export function TransactionBulkEditDialog({
  open,
  onOpenChange,
  ids,
  transactions,
  onDone,
}: TransactionBulkEditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-lg"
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
        <BulkEditForm
          ids={ids}
          transactions={transactions}
          onDone={() => {
            onDone();
            onOpenChange(false);
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

const TYPE_LABEL = { expense: "chi", income: "thu", transfer: "chuyển khoản", debt: "vay nợ" } as const;

function BulkEditForm({
  ids,
  transactions,
  onDone,
  onCancel,
}: {
  ids: string[];
  transactions: TransactionClient[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const categoriesQuery = useQuery({ queryKey: ["categories"], queryFn: listCategories });
  const [categoryOn, setCategoryOn] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [dateOn, setDateOn] = useState(false);
  const [date, setDate] = useState<Date>(() => new Date());
  const [noteOn, setNoteOn] = useState(false);
  const [noteMode, setNoteMode] = useState<"replace" | "append">("append");
  const [noteText, setNoteText] = useState("");
  const [saving, setSaving] = useState(false);

  const counts = useMemo(() => {
    const result = { expense: 0, income: 0, transfer: 0, debt: 0 };
    for (const tx of transactions) {
      result[tx.type] += 1;
    }
    return result;
  }, [transactions]);
  const summary = (Object.keys(counts) as (keyof typeof counts)[])
    .filter((type) => counts[type] > 0)
    .map((type) => `${counts[type]} ${TYPE_LABEL[type]}`)
    .join(", ");

  const allLoaded = transactions.length === ids.length;
  const kind =
    allLoaded && counts.transfer === 0
      ? counts.expense === ids.length
        ? "expense"
        : counts.income === ids.length
          ? "income"
          : null
      : null;
  const categories = (categoriesQuery.data ?? []).filter((item) => item.kind === kind);

  const canApply =
    (categoryOn || dateOn || noteOn) &&
    (!categoryOn || Boolean(categoryId)) &&
    (!noteOn || noteMode === "replace" || noteText.trim() !== "");

  async function apply() {
    setSaving(true);
    const result = await bulkUpdateTransactionsAction({
      ids,
      categoryId: categoryOn ? categoryId : undefined,
      date: dateOn ? format(date, "yyyy-MM-dd") : undefined,
      note: noteOn ? { mode: noteMode, text: noteText } : undefined,
    });
    if (!result.success) {
      setSaving(false);
      toast.error(result.error);
      return;
    }
    toast.success(`Đã cập nhật ${result.data.updated} giao dịch`);
    await queryClient.invalidateQueries();
    onDone();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Sửa {ids.length} giao dịch</DialogTitle>
        <DialogDescription>
          {summary ? `(${summary})` : null} Chỉ các trường được bật mới thay đổi.
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-1 gap-4">
        <Section
          label="Danh mục"
          checked={categoryOn}
          onCheckedChange={setCategoryOn}
          disabled={!kind}
          hint={
            kind
              ? undefined
              : "Chỉ đổi danh mục khi các giao dịch cùng là Chi hoặc cùng là Thu"
          }
        >
          <CategoryTreeSelect
            categories={categories}
            value={categoryId}
            onChange={setCategoryId}
          />
        </Section>

        <Section
          label="Ngày"
          checked={dateOn}
          onCheckedChange={setDateOn}
          hint="Giữ nguyên giờ của từng giao dịch"
        >
          <DatePicker value={date} onChange={setDate} />
        </Section>

        <Section label="Ghi chú" checked={noteOn} onCheckedChange={setNoteOn}>
          <Tabs
            value={noteMode}
            onValueChange={(value) => setNoteMode(value as "replace" | "append")}
          >
            <TabsList>
              <TabsTrigger value="replace">Thay thế</TabsTrigger>
              <TabsTrigger value="append">Nối thêm</TabsTrigger>
            </TabsList>
          </Tabs>
          <Textarea
            rows={2}
            value={noteText}
            maxLength={1000}
            onChange={(event) => setNoteText(event.target.value)}
          />
        </Section>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Hủy
        </Button>
        <Button onClick={apply} disabled={!canApply || saving}>
          {saving ? "Đang lưu..." : "Áp dụng"}
        </Button>
      </DialogFooter>
    </>
  );
}

function Section({
  label,
  checked,
  onCheckedChange,
  disabled,
  hint,
  children,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  const active = checked && !disabled;
  return (
    <div className="grid grid-cols-1 gap-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        <Switch
          checked={active}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
          aria-label={`Sửa ${label.toLowerCase()}`}
        />
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      <div className={cn("grid grid-cols-1 gap-2", !active && "pointer-events-none opacity-50")}>
        {children}
      </div>
    </div>
  );
}
