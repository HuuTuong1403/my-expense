import { budgetLevel, budgetPercent, type BudgetLevel } from "@/lib/budget-plan";
import { cn } from "@/lib/utils";

const BAR: Record<BudgetLevel, string> = {
  ok: "bg-primary",
  warning: "bg-warning",
  over: "bg-expense",
};
const TAG: Record<BudgetLevel, string> = {
  ok: "bg-income-soft text-income",
  warning: "bg-warning-soft text-warning",
  over: "bg-expense-soft text-expense",
};

export function BudgetBar({ spent, amount }: { spent: number; amount: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={cn("h-full rounded-full transition-[width]", BAR[budgetLevel(spent, amount)])}
        style={{ width: `${Math.min(100, budgetPercent(spent, amount))}%` }}
      />
    </div>
  );
}

export function BudgetTag({
  spent,
  amount,
  prefix = "",
}: {
  spent: number;
  amount: number;
  prefix?: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-xs leading-4 font-medium",
        TAG[budgetLevel(spent, amount)],
      )}
    >
      {prefix}
      {budgetPercent(spent, amount)}%
    </span>
  );
}
