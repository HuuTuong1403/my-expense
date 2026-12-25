"use client";

import { format } from "date-fns";
import { Plus, X } from "lucide-react";
import { AmountInput } from "@/components/amount-input";
import { CategoryMultiSelect } from "@/components/category-multi-select";
import { DateRangePicker } from "@/components/date-range-picker";
import { isNestedOverlay } from "@/components/transactions/transaction-single-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toggleCategory } from "@/lib/category-selection";
import { PERIOD_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CategoryClient, PeriodFilter } from "@/types";

export interface TransactionFilterState {
  period: PeriodFilter;
  from?: string;
  to?: string;
  keyword: string;
  categoryIds: string[];
  minAmount?: number;
  maxAmount?: number;
}

export const DEFAULT_FILTER: TransactionFilterState = {
  period: "this-month",
  keyword: "",
  categoryIds: [],
};

/** Filters that only show inside the sheet, for the badge on its button. */
export function hiddenFilterCount(value: TransactionFilterState): number {
  return (
    (value.categoryIds.length > 0 ? 1 : 0) +
    (value.minAmount !== undefined || value.maxAmount !== undefined ? 1 : 0)
  );
}

interface TransactionFiltersProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: TransactionFilterState;
  onChange: (value: TransactionFilterState) => void;
  categories: CategoryClient[];
  /** The calendar picks its own dates. */
  hidePeriod?: boolean;
}

export function TransactionFilters({
  open,
  onOpenChange,
  value,
  onChange,
  categories,
  hidePeriod = false,
}: TransactionFiltersProps) {
  // Children of a fully selected parent are covered by the parent's chip.
  const chosen = value.categoryIds
    .map((id) => categories.find((item) => item.id === id))
    .filter((item): item is CategoryClient => Boolean(item))
    .filter((item) => !item.parentId || !value.categoryIds.includes(item.parentId));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="gap-5 sm:max-w-lg"
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader className="flex-row items-center justify-between gap-3 pr-12">
          <DialogTitle className="pr-0 text-[1.375rem] leading-7">Bộ lọc</DialogTitle>
          <Button
            variant="link"
            size="sm"
            className="font-medium"
            onClick={() =>
              onChange(
                hidePeriod
                  ? { ...DEFAULT_FILTER, period: value.period, from: value.from, to: value.to }
                  : DEFAULT_FILTER,
              )
            }
          >
            Đặt lại
          </Button>
        </DialogHeader>

        {hidePeriod ? null : (
          <Group label="Thời gian">
            {Object.entries(PERIOD_LABEL).map(([key, label]) => (
              <Chip
                key={key}
                active={value.period === key}
                onClick={() => onChange({ ...value, period: key as PeriodFilter })}
              >
                {key === "custom" ? "Chọn ngày" : key === "all" ? "Tất cả" : label}
              </Chip>
            ))}
            {value.period === "custom" ? (
              <div className="w-full">
                <DateRangePicker
                  from={value.from ? new Date(value.from) : undefined}
                  to={value.to ? new Date(value.to) : undefined}
                  onChange={(range) =>
                    onChange({
                      ...value,
                      from: range.from ? format(range.from, "yyyy-MM-dd") : undefined,
                      to: range.to ? format(range.to, "yyyy-MM-dd") : undefined,
                    })
                  }
                />
              </div>
            ) : null}
          </Group>
        )}

        <Group label="Danh mục">
          {chosen.map((item) => (
            <Chip
              key={item.id}
              active
              ariaLabel={`Bỏ lọc ${item.name}`}
              onClick={() =>
                onChange({
                  ...value,
                  categoryIds: toggleCategory(categories, value.categoryIds, item.id),
                })
              }
            >
              {item.name}
              <X className="size-3.5" />
            </Chip>
          ))}
          <CategoryMultiSelect
            categories={categories}
            value={value.categoryIds}
            onChange={(categoryIds) => onChange({ ...value, categoryIds })}
            trigger={
              <Button variant="outline" className="h-11 rounded-full px-4 text-[0.8125rem]">
                <Plus className="text-primary" />
                {chosen.length > 0 ? "Thêm" : "Chọn danh mục"}
              </Button>
            }
          />
        </Group>

        <Group label="Khoảng tiền">
          <div className="grid w-full grid-cols-2 gap-2">
            <AmountInput
              value={value.minAmount ?? ""}
              placeholder="Từ"
              ariaLabel="Từ số tiền"
              onChange={(next) =>
                onChange({ ...value, minAmount: next === "" ? undefined : next })
              }
            />
            <AmountInput
              value={value.maxAmount ?? ""}
              placeholder="Đến"
              ariaLabel="Đến số tiền"
              onChange={(next) =>
                onChange({ ...value, maxAmount: next === "" ? undefined : next })
              }
            />
          </div>
        </Group>

        <DialogFooter>
          <Button className="w-full" onClick={() => onOpenChange(false)}>
            Xem giao dịch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-[0.8125rem] font-medium text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Chip({
  active,
  ariaLabel,
  onClick,
  children,
}: {
  active: boolean;
  ariaLabel?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-[0.8125rem] font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        active
          ? "border-primary bg-primary font-semibold text-primary-foreground"
          : "bg-card hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
