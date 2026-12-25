"use client";

import { Calendar } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PERIOD_LABEL } from "@/lib/format";
import type { PeriodFilter } from "@/types";

interface PeriodChipProps {
  value: PeriodFilter;
  onChange: (value: PeriodFilter) => void;
}

export function PeriodChip({ value, onChange }: PeriodChipProps) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as PeriodFilter)}>
      <SelectTrigger
        aria-label="Thời gian"
        className="max-w-48 rounded-full text-[0.8125rem] font-medium data-[size=default]:h-11"
      >
        <Calendar className="text-primary" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {Object.entries(PERIOD_LABEL).map(([key, label]) => (
          <SelectItem key={key} value={key}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
