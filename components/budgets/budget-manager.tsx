"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AppIcon } from "@/components/app-icon";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { listBudgetsAction, upsertBudgetAction } from "@/actions/budgets";
import { currentYearMonth } from "@/lib/date-range";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

export function BudgetManager() {
  const defaults = currentYearMonth();
  const [year, setYear] = useState(defaults.year);
  const [month, setMonth] = useState(defaults.month);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["budgets", year, month],
    queryFn: async () => {
      const result = await listBudgetsAction({ year, month });
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data;
    },
  });

  const items = query.data?.items ?? [];
  const totalBudget = items.reduce((sum, item) => sum + item.amount, 0);
  const totalSpent = items.reduce((sum, item) => sum + item.spent, 0);

  async function save(categoryId: string, amount: number) {
    const result = await upsertBudgetAction({
      categoryId,
      year,
      month,
      amount,
    });
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["budgets", year, month] });
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input
          type="number"
          className="w-28"
          value={year}
          onChange={(event) => setYear(Number(event.target.value))}
        />
        <Input
          type="number"
          className="w-24"
          min={1}
          max={12}
          value={month}
          onChange={(event) => setMonth(Number(event.target.value))}
        />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Tổng ngân sách tháng</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-2 text-lg font-semibold">
            {formatVnd(totalSpent)} / {formatVnd(totalBudget)}
          </p>
          <BudgetBar spent={totalSpent} amount={totalBudget} />
        </CardContent>
      </Card>
      <div className="space-y-3">
        {items.map((item) => (
          <Card key={item.categoryId}>
            <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className="flex size-9 items-center justify-center rounded-full"
                  style={{
                    color: item.categoryColor,
                    backgroundColor: `${item.categoryColor}22`,
                  }}
                >
                  <AppIcon
                    name={item.categoryIcon ?? "MdCategory"}
                    className="size-4"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{item.categoryName}</p>
                    {item.amount > 0 && item.spent / item.amount >= 1 ? (
                      <Badge variant="destructive">Vượt ngân sách</Badge>
                    ) : item.amount > 0 && item.spent / item.amount >= 0.8 ? (
                      <Badge variant="outline">Cảnh báo 80%</Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Đã chi {formatVnd(item.spent)}
                  </p>
                  <BudgetBar spent={item.spent} amount={item.amount} />
                </div>
              </div>
              <BudgetAmountField
                key={`${item.categoryId}-${item.amount}`}
                amount={item.amount}
                onSave={(next) => save(item.categoryId, next)}
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function BudgetAmountField({
  amount,
  onSave,
}: {
  amount: number;
  onSave: (value: number) => void;
}) {
  const [value, setValue] = useState<number | "">(amount);

  return (
    <AmountInput
      className="w-36"
      value={value}
      onChange={setValue}
      onBlur={() => onSave(parseAmountInput(value))}
    />
  );
}

function BudgetBar({ spent, amount }: { spent: number; amount: number }) {
  const percent =
    amount > 0 ? Math.min(100, Math.round((spent / amount) * 100)) : 0;
  const barClass =
    amount > 0 && spent / amount >= 1
      ? "bg-destructive"
      : amount > 0 && spent / amount >= 0.8
        ? "bg-amber-500"
        : "bg-primary";

  return (
    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={cn("h-full rounded-full transition-all", barClass)}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
