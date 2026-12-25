import { BudgetBar, BudgetTag } from "@/components/budgets/budget-bar";
import { Card } from "@/components/ui/card";
import { budgetTotals, daysLeftInMonth, perDay } from "@/lib/budget-plan";
import { toVnDateKey } from "@/lib/date-range";
import { formatVnd } from "@/lib/format";
import type { BudgetClient } from "@/types";

interface DailyBudgetCardProps {
  items: BudgetClient[];
  year: number;
  month: number;
}

/** How much can still be spent each day; for other months, how the month went. */
export function DailyBudgetCard({ items, year, month }: DailyBudgetCardProps) {
  const total = budgetTotals(items);
  if (total.amount === 0) {
    return null;
  }
  const days = daysLeftInMonth(year, month, toVnDateKey(new Date()));
  const over = total.remaining < 0;

  return (
    <Card className="gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
            {days === null ? "Đã chi trong ngân sách" : "Còn tiêu được mỗi ngày"}
          </p>
          <p className="text-[1.375rem] leading-7 font-semibold">
            {formatVnd(days === null ? total.spent : perDay(total.remaining, days))}
          </p>
        </div>
        <BudgetTag spent={total.spent} amount={total.amount} prefix="Đã dùng " />
      </div>
      <BudgetBar spent={total.spent} amount={total.amount} />
      <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
        {over
          ? `Vượt ${formatVnd(-total.remaining)} so với ngân sách ${formatVnd(total.amount)}`
          : days === null
            ? `Còn ${formatVnd(total.remaining)} trong ${formatVnd(total.amount)}`
            : `Còn ${formatVnd(total.remaining)} cho ${days} ngày cuối tháng`}
      </p>
    </Card>
  );
}
