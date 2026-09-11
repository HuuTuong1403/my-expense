"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface AmountInputProps {
  value: number | "";
  onChange: (value: number | "") => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
}

function formatGrouped(digits: string) {
  if (!digits) {
    return "";
  }
  const normalized = digits.replace(/^0+(?=\d)/, "");
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function parseDigits(raw: string) {
  return raw.replace(/\D/g, "");
}

export function AmountInput({
  value,
  onChange,
  onBlur,
  placeholder = "0",
  className,
}: AmountInputProps) {
  const display =
    value === "" || value === undefined || Number.isNaN(Number(value))
      ? ""
      : formatGrouped(String(Math.trunc(Math.abs(Number(value)))));

  return (
    <Input
      inputMode="numeric"
      className={cn(className)}
      value={display}
      placeholder={placeholder}
      onBlur={onBlur}
      onChange={(event) => {
        const digits = parseDigits(event.target.value);
        if (!digits) {
          onChange("");
          return;
        }
        onChange(Number(digits));
      }}
    />
  );
}

export function parseAmountInput(value: number | ""): number {
  return value === "" ? 0 : value;
}
