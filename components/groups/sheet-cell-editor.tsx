"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { DatePicker } from "@/components/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { nextAmountText } from "@/lib/amount-expression";
import { keyToLocalDate, localDateToKey } from "@/lib/date-range";
import { FUND } from "@/lib/group-split";
import { parseMoney } from "@/lib/sheet-cells";
import { cn } from "@/lib/utils";
import type { GroupMemberClient } from "@/types";

// The field inside the cell being typed in. It fills the cell, so nothing moves.

const FIELD =
  "absolute inset-0 size-full bg-primary-soft px-2.5 text-primary-soft-foreground outline-2 -outline-offset-2 outline-solid outline-primary";

interface EditorProps {
  label: string;
  onKeyDown: React.KeyboardEventHandler;
  /** The focus left the cell. */
  onLeave: () => void;
}

interface TextEditorProps extends EditorProps {
  value: string;
  onChange: (text: string) => void;
  money: boolean;
  /** Phone: money is typed on the app's keypad, the system one stays away. */
  compact: boolean;
  placeholder?: string;
  className?: string;
}

export function TextEditor({
  label,
  value,
  onChange,
  money,
  compact,
  placeholder,
  className,
  onKeyDown,
  onLeave,
}: TextEditorProps) {
  const ref = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const input = ref.current;
    if (!input) return;
    // The table scrolls to the cell itself: the browser does not know the frozen columns.
    input.focus({ preventScroll: true });
    // A number is mostly typed anew, a text mostly added to.
    if (money) input.select();
    else input.setSelectionRange(input.value.length, input.value.length);
  }, [money]);

  return (
    <input
      ref={ref}
      type="text"
      aria-label={label}
      autoComplete="off"
      inputMode={money && compact ? "none" : "text"}
      enterKeyHint={compact ? "next" : undefined}
      maxLength={money ? 60 : 200}
      placeholder={placeholder}
      aria-invalid={money && parseMoney(value) === "invalid" ? true : undefined}
      className={cn(
        FIELD,
        "placeholder:text-muted-foreground aria-invalid:outline-destructive",
        // Under 16px, iOS zooms the page in on focus.
        compact ? "px-2 text-base" : "text-[length:inherit]",
        money && "text-right",
        className,
      )}
      value={value}
      onChange={(event) =>
        onChange(money ? nextAmountText(event.target.value).text : event.target.value)
      }
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        // Still the active element: only the window lost the focus.
        if (document.activeElement !== event.currentTarget) onLeave();
      }}
    />
  );
}

interface ChoiceEditorProps extends EditorProps {
  /** Shows the choices at once. */
  opened: boolean;
  onClosed: () => void;
}

/** Focus, and leaving it, of a button whose choices open in a layer of their own. */
function useChoice({ opened, onClosed, onLeave }: ChoiceEditorProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(opened);

  useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return {
    ref,
    open,
    setOpen: (next: boolean) => {
      setOpen(next);
      if (!next) onClosed();
    },
    onBlur: () => {
      if (!open && document.activeElement !== ref.current) onLeave();
    },
  };
}

interface PayerEditorProps extends ChoiceEditorProps {
  value: string | null;
  members: GroupMemberClient[];
  fundEnabled: boolean;
  onPick: (payer: string) => void;
}

export function PayerEditor(props: PayerEditorProps) {
  const { label, value, members, fundEnabled, onPick, onKeyDown } = props;
  const { ref, open, setOpen, onBlur } = useChoice(props);
  const known = (value === FUND && fundEnabled) || members.some((member) => member.id === value);

  return (
    <Select
      open={open}
      onOpenChange={setOpen}
      value={known && value ? value : ""}
      onValueChange={onPick}
    >
      <SelectTrigger
        ref={ref}
        aria-label={label}
        className={cn(
          FIELD,
          "rounded-none border-0 py-0 text-[length:inherit] focus-visible:ring-0 data-[size=default]:h-full md:data-[size=default]:h-full",
        )}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      >
        <SelectValue placeholder="Chọn" />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {fundEnabled ? <SelectItem value={FUND}>Quỹ</SelectItem> : null}
        {members.map((member) => (
          <SelectItem key={member.id} value={member.id}>
            {member.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface DateEditorProps extends ChoiceEditorProps {
  value: string;
  text: string;
  onPick: (date: string) => void;
}

export function DateEditor(props: DateEditorProps) {
  const { label, value, text, opened, onPick, onKeyDown } = props;
  const { ref, setOpen, onBlur } = useChoice(props);

  return (
    <DatePicker
      value={keyToLocalDate(value)}
      onChange={(date) => onPick(localDateToKey(date))}
      defaultOpen={opened}
      onOpenChange={setOpen}
      trigger={
        <button
          ref={ref}
          type="button"
          aria-label={`${label}: ${text}`}
          className={cn(FIELD, "flex items-center justify-between gap-1 text-left")}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
        >
          {text}
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
      }
    />
  );
}
