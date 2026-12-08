"use client";

import { format } from "date-fns";
import { PERIOD_LABEL } from "@/lib/format";
import type { CategoryClient, PeriodFilter } from "@/types";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateRangePicker } from "@/components/date-range-picker";
import { CategoryMultiSelect } from "@/components/category-multi-select";
import { AmountInput } from "@/components/amount-input";

export interface TransactionFilterState {
  period: PeriodFilter;
  from?: string;
  to?: string;
  keyword: string;
  categoryIds: string[];
  minAmount?: number;
  maxAmount?: number;
}

interface TransactionFiltersProps {
  value: TransactionFilterState;
  onChange: (value: TransactionFilterState) => void;
  categories: CategoryClient[];
  hidePeriod?: boolean;
}

export function TransactionFilters({
  value,
  onChange,
  categories,
  hidePeriod = false,
}: TransactionFiltersProps) {
  return (
    <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-4">
      <Input
        placeholder="Tìm ghi chú..."
        value={value.keyword}
        onChange={(event) =>
          onChange({ ...value, keyword: event.target.value })
        }
      />
      {hidePeriod ? null : (
        <Select
          value={value.period}
          onValueChange={(period) =>
            onChange({ ...value, period: period as PeriodFilter })
          }
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(PERIOD_LABEL).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {!hidePeriod && value.period === "custom" ? (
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
      ) : null}
      <CategoryMultiSelect
        categories={categories}
        value={value.categoryIds}
        onChange={(categoryIds) => onChange({ ...value, categoryIds })}
      />
      <div className="flex items-center gap-2">
        <AmountInput
          value={value.minAmount ?? ""}
          placeholder="Từ số tiền"
          onChange={(next) =>
            onChange({ ...value, minAmount: next === "" ? undefined : next })
          }
        />
        <span className="shrink-0 text-muted-foreground">–</span>
        <AmountInput
          value={value.maxAmount ?? ""}
          placeholder="Đến số tiền"
          onChange={(next) =>
            onChange({ ...value, maxAmount: next === "" ? undefined : next })
          }
        />
      </div>
    </div>
  );
}
