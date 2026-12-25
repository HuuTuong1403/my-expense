import type { YearMonth } from "@/lib/budget-plan";

export const COPY_LOOKBACK_MONTHS = 12;

export interface BudgetRow extends YearMonth {
  categoryId: string;
  amount: number;
}

export interface BudgetCopyPlan {
  source: YearMonth;
  items: { categoryId: string; amount: number }[];
}

const indexOf = ({ year, month }: YearMonth) => year * 12 + month;

/**
 * What "Dùng lại" would add to the target month: budgets of the latest earlier
 * month that has any, for categories not set yet. Null when there is nothing to
 * add or the target month has passed.
 */
export function planBudgetCopy({
  target,
  current,
  rows,
  categoryIds,
}: {
  target: YearMonth;
  current: YearMonth;
  rows: BudgetRow[];
  categoryIds: string[];
}): BudgetCopyPlan | null {
  const targetIndex = indexOf(target);
  if (targetIndex < indexOf(current)) {
    return null;
  }

  const planned = rows.filter((row) => row.amount > 0);
  const sourceIndex = Math.max(
    ...planned
      .map(indexOf)
      .filter((index) => index < targetIndex && index >= targetIndex - COPY_LOOKBACK_MONTHS),
  );
  const sourceRows = planned.filter((row) => indexOf(row) === sourceIndex);
  if (sourceRows.length === 0) {
    return null;
  }

  const known = new Set(categoryIds);
  const alreadySet = new Set(
    planned.filter((row) => indexOf(row) === targetIndex).map((row) => row.categoryId),
  );
  const items = sourceRows
    .filter((row) => known.has(row.categoryId) && !alreadySet.has(row.categoryId))
    .map(({ categoryId, amount }) => ({ categoryId, amount }));
  if (items.length === 0) {
    return null;
  }
  const { year, month } = sourceRows[0];
  return { source: { year, month }, items };
}
