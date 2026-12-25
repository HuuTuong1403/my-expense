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
  value: Date;
  onChange: (date: Date) => void;
  className?: string;
  /** Replaces the default full-width button. */
  trigger?: React.ReactNode;
  /** Rendered under the calendar, e.g. a time field. */
  footer?: React.ReactNode;
}

export function DatePicker({ value, onChange, className, trigger, footer }: DatePickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button
            variant="outline"
            className={cn("w-full justify-start font-normal", className)}
          >
            <CalendarIcon className="size-4" />
            {format(value, "dd/MM/yyyy")}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-auto overflow-hidden p-0" align="start">
        <Calendar
          mode="single"
          selected={value}
          onSelect={(date) => {
            if (!date) {
              return;
            }
            onChange(date);
            setOpen(false);
          }}
          locale={vi}
        />
        {footer}
      </PopoverContent>
    </Popover>
  );
}
