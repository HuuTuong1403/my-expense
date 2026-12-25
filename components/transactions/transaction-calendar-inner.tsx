"use client";

import { useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import multiMonthPlugin from "@fullcalendar/multimonth";
import interactionPlugin from "@fullcalendar/interaction";
import viLocale from "@fullcalendar/core/locales/vi";
import { useQuery } from "@tanstack/react-query";
import type { DatesSetArg, EventContentArg } from "@fullcalendar/core";
import { getCalendarStatsAction } from "@/actions/transactions";
import { formatVnd, formatVndCompact } from "@/lib/format";
import { toVnDateKey } from "@/lib/date-range";
import type { CalendarDayStat } from "@/types";

interface TransactionCalendarInnerProps {
  keyword: string;
  walletId: string;
  categoryIds: string[];
  minAmount?: number;
  maxAmount?: number;
  onSelectDay: (date: string) => void;
}

export function TransactionCalendarInner({
  keyword,
  walletId,
  categoryIds,
  minAmount,
  maxAmount,
  onSelectDay,
}: TransactionCalendarInnerProps) {
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);

  const statsQuery = useQuery({
    queryKey: [
      "calendar-stats",
      range,
      keyword,
      walletId,
      categoryIds,
      minAmount,
      maxAmount,
    ],
    enabled: Boolean(range),
    queryFn: async () => {
      if (!range) {
        return [];
      }
      const result = await getCalendarStatsAction({
        from: range.from,
        to: range.to,
        keyword,
        walletId,
        categoryIds,
        minAmount,
        maxAmount,
      });
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data ?? [];
    },
  });

  const events = useMemo(
    () =>
      (statsQuery.data ?? [])
        .filter((item) => item.income > 0 || item.expense > 0)
        .map((item) => ({
          id: item.date,
          start: item.date,
          allDay: true,
          title: `${item.income}-${item.expense}`,
          extendedProps: item,
        })),
    [statsQuery.data],
  );

  function onDatesSet(arg: DatesSetArg) {
    const from = toVnDateKey(arg.start);
    const to = toVnDateKey(new Date(arg.end.getTime() - 1));
    setRange((current) => {
      if (current?.from === from && current?.to === to) {
        return current;
      }
      return { from, to };
    });
  }

  return (
    <div className="transaction-calendar overflow-hidden rounded-xl border bg-card p-2 md:p-4">
      <FullCalendar
        plugins={[dayGridPlugin, multiMonthPlugin, interactionPlugin]}
        initialView="dayGridMonth"
        locale={viLocale}
        height="auto"
        firstDay={1}
        headerToolbar={{
          left: "prev,next today",
          center: "title",
          right: "dayGridDay,dayGridWeek,dayGridMonth,multiMonthYear",
        }}
        buttonText={{
          today: "Hôm nay",
          day: "Ngày",
          week: "Tuần",
          month: "Tháng",
          year: "Năm",
          dayGridDay: "Ngày",
          dayGridWeek: "Tuần",
          dayGridMonth: "Tháng",
          multiMonthYear: "Năm",
        }}
        eventDisplay="block"
        dayMaxEvents={false}
        events={events}
        datesSet={onDatesSet}
        dateClick={(arg) => onSelectDay(arg.dateStr)}
        eventClick={(arg) => {
          const date = arg.event.startStr.slice(0, 10);
          if (date) {
            onSelectDay(date);
          }
        }}
        eventContent={(arg) => <DayTotals arg={arg} compact={arg.view.type === "multiMonthYear"} />}
      />
    </div>
  );
}

/** A day cell on a phone is too narrow for the full amount. */
function DayAmount({ value, compact }: { value: number; compact: boolean }) {
  if (compact) {
    return formatVndCompact(value);
  }
  return (
    <>
      <span className="sm:hidden">{formatVndCompact(value)}</span>
      <span className="max-sm:hidden">{formatVnd(value)}</span>
    </>
  );
}

function DayTotals({
  arg,
  compact,
}: {
  arg: EventContentArg;
  compact: boolean;
}) {
  const stats = arg.event.extendedProps as CalendarDayStat;
  const income = Number(stats.income ?? 0);
  const expense = Number(stats.expense ?? 0);

  return (
    <div className="flex w-full flex-col gap-0.5 px-0.5 text-[10px] leading-tight sm:text-xs">
      {income > 0 ? (
        <span className="truncate font-medium text-income">+<DayAmount value={income} compact={compact} /></span>
      ) : null}
      {expense > 0 ? (
        <span className="truncate font-medium text-expense">-<DayAmount value={expense} compact={compact} /></span>
      ) : null}
    </div>
  );
}
