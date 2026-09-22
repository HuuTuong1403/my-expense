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
import { CategoryTreeSelect } from "@/components/category-tree-select";

export interface TransactionFilterState {
  period: PeriodFilter;
  from?: string;
  to?: string;
  keyword: string;
  categoryId: string;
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
      <CategoryTreeSelect
        categories={categories}
        value={value.categoryId || "all"}
        onChange={(categoryId) =>
          onChange({
            ...value,
            categoryId: categoryId === "all" ? "" : categoryId,
          })
        }
        placeholder="Tất cả danh mục"
        extraOptions={[{ value: "all", label: "Tất cả danh mục" }]}
      />
    </div>
  );
}
