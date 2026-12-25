"use client";

import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Copy, PiggyBank, Plus } from "lucide-react";
import { toast } from "sonner";
import { copyBudgetsAction, listBudgetsAction, upsertBudgetAction } from "@/actions/budgets";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { BudgetBar, BudgetTag } from "@/components/budgets/budget-bar";
import { DailyBudgetCard } from "@/components/budgets/daily-budget-card";
import { CategoryIcon } from "@/components/category-icon";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTitle } from "@/components/section-title";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAction } from "@/components/use-action";
import { daysLeftInMonth, perDay, shiftMonth } from "@/lib/budget-plan";
import { currentYearMonth, toVnDateKey } from "@/lib/date-range";
import { formatVnd } from "@/lib/format";
import type { BudgetClient } from "@/types";

/** `categoryId` "" = the user still has to pick a category. */
interface Editing {
  categoryId: string;
  amount: number;
}

export function BudgetManager() {
  const [{ year, month }, setMonth] = useState(currentYearMonth);
  const [editing, setEditing] = useState<Editing | null>(null);
  const query = useQuery({
    queryKey: ["budgets", year, month],
    queryFn: async () => {
      const result = await listBudgetsAction({ year, month });
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data;
    },
    placeholderData: keepPreviousData,
  });

  const { pending: copying, run } = useAction();

  const items = query.data?.items ?? [];
  // While another month loads, the previous one is still shown.
  const copySource = query.isPlaceholderData ? null : query.data?.copySource;
  const sourceName = copySource
    ? `tháng ${copySource.month}${copySource.year === year ? "" : `/${copySource.year}`}`
    : "";
  const copyBudgets = () =>
    run(
      () => copyBudgetsAction({ year, month }),
      (data) => `Đã đặt ngân sách cho ${data?.copied ?? 0} danh mục`,
    );
  const planned = items.filter((item) => item.amount > 0);
  const unplanned = items.filter((item) => item.amount === 0);
  const days = daysLeftInMonth(year, month, toVnDateKey(new Date()));

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Ngân sách">
        <Button
          variant="outline"
          size="icon"
          className="text-primary"
          aria-label="Đặt ngân sách"
          onClick={() => setEditing({ categoryId: "", amount: 0 })}
        >
          <Plus />
        </Button>
      </PageHeader>
      <div className="flex items-center justify-between md:justify-start md:gap-4">
        <Button
          variant="outline"
          size="icon"
          aria-label="Tháng trước"
          onClick={() => setMonth((current) => shiftMonth(current, -1))}
        >
          <ChevronLeft />
        </Button>
        <p className="min-w-32 text-center text-[0.9375rem] font-semibold" aria-live="polite">
          Tháng {month}/{year}
        </p>
        <Button
          variant="outline"
          size="icon"
          aria-label="Tháng sau"
          onClick={() => setMonth((current) => shiftMonth(current, 1))}
        >
          <ChevronRight />
        </Button>
      </div>

      {planned.length > 0 ? (
        <>
          <DailyBudgetCard items={items} year={year} month={month} />
          {copySource ? (
            <button
              type="button"
              disabled={copying}
              onClick={copyBudgets}
              className="flex min-h-13 w-full items-center gap-3 rounded-xl bg-primary-soft px-4 py-2 text-left text-[0.9375rem] font-semibold text-primary-soft-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
            >
              <Copy className="size-5 shrink-0" />
              <span className="min-w-0 flex-1">
                Dùng lại {sourceName} cho {copySource.count} danh mục còn thiếu
              </span>
              <ChevronRight className="size-[1.125rem] shrink-0" />
            </button>
          ) : null}
          <SectionTitle title="Theo danh mục" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
            {planned.map((item) => (
              <BudgetCard
                key={item.categoryId}
                item={item}
                days={days}
                onClick={() =>
                  setEditing({ categoryId: item.categoryId, amount: item.amount })
                }
              />
            ))}
          </div>
        </>
      ) : query.data ? (
        <Card className="items-center gap-2 px-4 py-8 text-center">
          <PiggyBank className="size-8 text-muted-foreground" />
          <p className="font-semibold">Chưa đặt ngân sách tháng này</p>
          <p className="text-muted-foreground">
            Đặt mức chi cho từng danh mục để biết mỗi ngày còn tiêu được bao nhiêu.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {copySource ? (
              <Button disabled={copying} onClick={copyBudgets}>
                {copying ? "Đang đặt..." : `Dùng lại ngân sách ${sourceName}`}
              </Button>
            ) : null}
            <Button
              variant={copySource ? "outline" : "default"}
              onClick={() => setEditing({ categoryId: "", amount: 0 })}
            >
              Đặt ngân sách
            </Button>
          </div>
        </Card>
      ) : (
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
      )}

      {unplanned.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle title="Chưa đặt ngân sách" />
          <Card className="gap-0 py-1 md:grid md:grid-cols-2">
            {unplanned.map((item) => (
              <button
                key={item.categoryId}
                type="button"
                className="flex min-h-16 items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/60"
                onClick={() => setEditing({ categoryId: item.categoryId, amount: 0 })}
              >
                <CategoryIcon icon={item.categoryIcon} color={item.categoryColor} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-semibold">
                    {item.categoryName}
                  </span>
                  <span className="block text-[0.8125rem] font-medium text-muted-foreground">
                    Đã chi {formatVnd(item.spent)}
                  </span>
                </span>
                <span className="text-[0.8125rem] font-medium text-primary">Đặt</span>
              </button>
            ))}
          </Card>
        </section>
      ) : null}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent>
          {editing ? (
            <BudgetForm
              initial={editing}
              items={items}
              year={year}
              month={month}
              onClose={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BudgetCard({
  item,
  days,
  onClick,
}: {
  item: BudgetClient;
  days: number | null;
  onClick: () => void;
}) {
  const remaining = item.amount - item.spent;
  return (
    <Card className="relative gap-2.5 p-3.5 transition-colors hover:bg-muted/40">
      <div className="flex items-center gap-3">
        <CategoryIcon icon={item.categoryIcon} color={item.categoryColor} />
        <div className="min-w-0 flex-1">
          <button
            type="button"
            className="block max-w-full truncate rounded-xl text-left text-[0.9375rem] leading-[1.375rem] font-semibold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            aria-label={`Sửa ngân sách ${item.categoryName}`}
            onClick={onClick}
          >
            {item.categoryName}
          </button>
          <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
            {formatVnd(item.spent)} / {formatVnd(item.amount)}
          </p>
        </div>
        <BudgetTag spent={item.spent} amount={item.amount} />
      </div>
      <BudgetBar spent={item.spent} amount={item.amount} />
      <p
        className={
          remaining < 0
            ? "text-[0.8125rem] font-medium text-expense"
            : "text-[0.8125rem] font-medium text-muted-foreground"
        }
      >
        {remaining < 0
          ? `Vượt ${formatVnd(-remaining)}`
          : `Còn ${formatVnd(remaining)}${
              days ? ` · ${formatVnd(perDay(remaining, days))} mỗi ngày` : ""
            }`}
      </p>
    </Card>
  );
}

function BudgetForm({
  initial,
  items,
  year,
  month,
  onClose,
}: {
  initial: Editing;
  items: BudgetClient[];
  year: number;
  month: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [amount, setAmount] = useState<number | "">(initial.amount || "");
  const [pending, setPending] = useState(false);
  const item = items.find((entry) => entry.categoryId === initial.categoryId);

  async function save(value: number) {
    setPending(true);
    const result = await upsertBudgetAction({ categoryId, year, month, amount: value });
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(value > 0 ? "Đã lưu ngân sách" : "Đã bỏ ngân sách");
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["budgets"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
    onClose();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{item ? `Ngân sách ${item.categoryName}` : "Đặt ngân sách"}</DialogTitle>
        <DialogDescription>
          Tháng {month}/{year}
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-1 gap-3">
        {item ? null : (
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Danh mục</Label>
            <Select
              value={categoryId}
              onValueChange={(next) => {
                setCategoryId(next);
                setAmount(items.find((entry) => entry.categoryId === next)?.amount || "");
              }}
            >
              <SelectTrigger className="w-full" aria-label="Danh mục">
                <SelectValue placeholder="Chọn danh mục" />
              </SelectTrigger>
              <SelectContent position="popper">
                {items.map((entry) => (
                  <SelectItem key={entry.categoryId} value={entry.categoryId}>
                    {entry.categoryName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="grid grid-cols-1 gap-1.5">
          <Label>Số tiền mỗi tháng</Label>
          <AmountInput value={amount} onChange={setAmount} />
        </div>
      </div>
      <DialogFooter>
        {initial.amount > 0 ? (
          <Button variant="destructive" disabled={pending} onClick={() => void save(0)}>
            Bỏ ngân sách
          </Button>
        ) : null}
        <Button
          className="sm:min-w-28"
          disabled={pending || !categoryId || amount === ""}
          onClick={() => void save(parseAmountInput(amount))}
        >
          {pending ? "Đang lưu..." : "Lưu"}
        </Button>
      </DialogFooter>
    </>
  );
}
