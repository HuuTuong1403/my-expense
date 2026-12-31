"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  evaluateAmount,
  formatAmountText,
  isFormattedNumber,
  nextAmountText,
} from "@/lib/amount-expression";
import { cn } from "@/lib/utils";

interface AmountInputProps {
  value: number | "";
  onChange: (value: number | "") => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
  /** For a visible <Label htmlFor>, instead of ariaLabel. */
  id?: string;
  /** A mistake found by the form, besides an expression that cannot be computed. */
  invalid?: boolean;
  describedBy?: string;
  ref?: React.Ref<HTMLInputElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

export function AmountInput({
  value,
  onChange,
  onBlur,
  placeholder = "0",
  className,
  inputClassName,
  ariaLabel,
  id,
  invalid,
  describedBy,
  ref,
  onKeyDown,
}: AmountInputProps) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  // An invalid expression left behind on blur stays visible (marked invalid)
  // instead of being wiped.
  const [invalidDraft, setInvalidDraft] = useState<string | null>(null);
  // Unfocused: show the external value (or the invalid draft). Focused: typed text.
  const shown = focused ? text : (invalidDraft ?? formatAmountText(value));

  const isExpression = shown.trim() !== "" && !isFormattedNumber(shown);
  const result = isExpression ? evaluateAmount(shown) : null;

  function handleChange(raw: string) {
    const next = nextAmountText(raw);
    setText(next.text);
    onChange(next.value);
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
        id={id}
        aria-describedby={describedBy}
        inputMode="text"
        autoComplete="off"
        aria-label={ariaLabel}
        className={cn(isExpression && "pr-24", inputClassName)}
        value={shown}
        placeholder={placeholder}
        aria-invalid={invalid || (isExpression && result === null) ? true : undefined}
        onFocus={() => {
          setText(invalidDraft ?? formatAmountText(value));
          setFocused(true);
        }}
        onBlur={() => {
          commit();
          setInvalidDraft(isExpression && result === null ? text : null);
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
