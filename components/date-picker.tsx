"use client";

import { useState } from "react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  value: Date | null;
  onChange: (date: Date) => void;
  className?: string;
  /** Names the default button for screen readers. */
  label?: string;
  /** Shown in the default button while there is no date. */
  placeholder?: string;
  /** Replaces the default full-width button. */
  trigger?: React.ReactNode;
  /** Rendered under the calendar, e.g. a time field. */
  footer?: React.ReactNode;
  /** Shows the calendar right away. */
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function DatePicker({
  value,
  onChange,
  className,
  label,
  placeholder,
  trigger,
  footer,
  defaultOpen = false,
  onOpenChange,
}: DatePickerProps) {
  const [open, setOpen] = useState(defaultOpen);
  const text = value ? format(value, "dd/MM/yyyy") : placeholder;

  function changeOpen(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
  }

  return (
    <Popover modal open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button
            variant="outline"
            className={cn(
              "w-full justify-start font-normal",
              !value && "text-muted-foreground",
              className,
            )}
            aria-label={label ? `${label}: ${text}` : undefined}
          >
            <CalendarIcon className="size-4" />
            {text}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-auto overflow-hidden p-0" align="start">
        <Calendar
          mode="single"
          selected={value ?? undefined}
          onSelect={(date) => {
            if (!date) {
              return;
            }
            onChange(date);
            changeOpen(false);
          }}
          locale={vi}
        />
        {footer}
      </PopoverContent>
    </Popover>
  );
}
