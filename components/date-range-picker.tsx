"use client";

import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface DateRangePickerProps {
  from?: Date;
  to?: Date;
  onChange: (range: { from?: Date; to?: Date }) => void;
}

export function DateRangePicker({ from, to, onChange }: DateRangePickerProps) {
  const selected: DateRange | undefined = from || to ? { from, to } : undefined;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className={cn("w-full justify-start", !from && "text-muted-foreground")}>
          <CalendarIcon className="size-4" />
          {from ? (
            to ? (
              `${format(from, "dd/MM/yyyy")} - ${format(to, "dd/MM/yyyy")}`
            ) : (
              format(from, "dd/MM/yyyy")
            )
          ) : (
            "Chọn khoảng ngày"
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto max-w-[calc(100vw-2rem)] overflow-x-auto p-0"
        align="start"
        collisionPadding={16}
      >
        <Calendar
          mode="range"
          selected={selected}
          onSelect={(range) => onChange({ from: range?.from, to: range?.to })}
          numberOfMonths={2}
          locale={vi}
          classNames={{
            months: "relative flex flex-col gap-4 sm:flex-row",
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
