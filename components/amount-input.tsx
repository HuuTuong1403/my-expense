"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  evaluateAmount,
  formatAmountText,
  isPlainNumber,
} from "@/lib/amount-expression";
import { cn } from "@/lib/utils";

interface AmountInputProps {
  value: number | "";
  onChange: (value: number | "") => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
  ref?: React.Ref<HTMLInputElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

export function AmountInput({
  value,
  onChange,
  onBlur,
  placeholder = "0",
  className,
  ref,
  onKeyDown,
}: AmountInputProps) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  // Unfocused: always show the external value. Focused: show what is typed.
  const shown = focused ? text : formatAmountText(value);

  const isExpression = shown.trim() !== "" && !isPlainNumber(shown);
  const result = isExpression ? evaluateAmount(shown) : null;

  function handleChange(raw: string) {
    if (raw.trim() === "") {
      setText("");
      onChange("");
      return;
    }
    if (isPlainNumber(raw)) {
      const digits = raw.replace(/\D/g, "");
      const next = digits ? Number(digits) : "";
      setText(formatAmountText(next));
      onChange(next);
      return;
    }
    setText(raw);
    onChange(evaluateAmount(raw) ?? "");
  }

  function commit() {
    if (isExpression && result !== null) {
      setText(formatAmountText(result));
    }
  }

  return (
    <div className={cn("relative", className)}>
      <Input
        ref={ref}
        inputMode="text"
        autoComplete="off"
        className={cn(isExpression && "pr-24")}
        value={shown}
        placeholder={placeholder}
        aria-invalid={isExpression && result === null ? true : undefined}
        onFocus={() => {
          setText(formatAmountText(value));
          setFocused(true);
        }}
        onBlur={() => {
          commit();
          setFocused(false);
          onBlur?.();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && isExpression) {
            event.preventDefault();
            commit();
          }
          onKeyDown?.(event);
        }}
        onChange={(event) => handleChange(event.target.value)}
      />
      {isExpression && result !== null ? (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
          = {formatAmountText(result)}
        </span>
      ) : null}
    </div>
  );
}

export function parseAmountInput(value: number | ""): number {
  return value === "" ? 0 : value;
}
