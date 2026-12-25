export type BudgetLevel = "ok" | "warning" | "over";

export interface YearMonth {
  year: number;
  month: number;
}

export function budgetLevel(spent: number, amount: number): BudgetLevel {
  const ratio = amount > 0 ? spent / amount : 0;
  return ratio >= 1 ? "over" : ratio >= 0.8 ? "warning" : "ok";
}

export function budgetPercent(spent: number, amount: number): number {
  return amount > 0 ? Math.floor((spent / amount) * 100) : 0;
}

/** Spending in categories without a budget is left out: it has nothing to be compared with. */
export function budgetTotals(items: { amount: number; spent: number }[]) {
  const planned = items.filter((item) => item.amount > 0);
  const amount = planned.reduce((sum, item) => sum + item.amount, 0);
  const spent = planned.reduce((sum, item) => sum + item.spent, 0);
  return { amount, spent, remaining: amount - spent };
}

/** Days left including today, or null when the month is not the current one. */
export function daysLeftInMonth(year: number, month: number, todayKey: string): number | null {
  const [todayYear, todayMonth, todayDay] = todayKey.split("-").map(Number);
  if (todayYear !== year || todayMonth !== month) {
    return null;
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate() - todayDay + 1;
}

export function perDay(remaining: number, days: number): number {
  return Math.max(0, Math.floor(remaining / days));
}

export function shiftMonth({ year, month }: YearMonth, delta: number): YearMonth {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
