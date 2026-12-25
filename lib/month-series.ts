import { shiftMonth, type YearMonth } from "@/lib/budget-plan";

export interface MonthTotalRow {
  _id: { year: number; month: number; type: string };
  total: number;
}

export interface MonthPoint {
  label: string;
  income: number;
  expense: number;
}

export function monthsEndingAt(last: YearMonth, count: number): YearMonth[] {
  return Array.from({ length: count }, (_, index) => shiftMonth(last, index - count + 1));
}

/** One point per month, zero where nothing was recorded. */
export function fillMonths(months: YearMonth[], rows: MonthTotalRow[]): MonthPoint[] {
  const total = ({ year, month }: YearMonth, type: string) =>
    rows.find((row) => row._id.year === year && row._id.month === month && row._id.type === type)
      ?.total ?? 0;
  return months.map((item) => ({
    label: `T${item.month}`,
    income: total(item, "income"),
    expense: total(item, "expense"),
  }));
}
