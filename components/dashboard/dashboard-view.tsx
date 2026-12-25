"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FinanceCharts } from "@/components/reports/finance-charts";
import { formatDateTime, formatVnd } from "@/lib/format";
import { AppIcon } from "@/components/app-icon";
import { RecurringPendingCard } from "@/components/recurring/recurring-pending-card";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { getDashboardSummary } from "@/actions/dashboard";
import type { DashboardSummary } from "@/types";

interface DashboardViewProps {
  data: DashboardSummary;
}

export function DashboardView({ data: initialData }: DashboardViewProps) {
  // The server renders "all wallets"; the selected wallet lives in the browser,
  // so the client refetches once it is known and whenever it changes.
  const { selectedWalletId } = useSelectedWallet();
  const query = useQuery({
    queryKey: ["dashboard", selectedWalletId],
    queryFn: () => getDashboardSummary(selectedWalletId),
    initialData: selectedWalletId === "" ? initialData : undefined,
    placeholderData: keepPreviousData,
  });
  const data = query.data ?? initialData;
  const wallet = selectedWalletId
    ? data.wallets.find((item) => item.id === selectedWalletId)
    : undefined;

  return (
    <div className="space-y-4">
      <RecurringPendingCard />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {wallet ? (
          <Stat title={`Số dư ${wallet.name}`} value={formatVnd(wallet.currentBalance)} />
        ) : (
          <Stat title="Tài sản khả dụng" value={formatVnd(data.totalAvailable)} />
        )}
        <Stat title="Thu tháng này" value={formatVnd(data.monthIncome)} />
        <Stat title="Chi tháng này" value={formatVnd(data.monthExpense)} />
        <Stat title="Dòng tiền ròng" value={formatVnd(data.netCashFlow)} />
      </div>
      <FinanceCharts
        expenseByCategory={data.expenseByCategory}
        incomeByCategory={data.incomeByCategory}
        monthlyTrend={data.monthlyTrend}
      />
      <Card>
        <CardHeader>
          <CardTitle>Giao dịch gần đây</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.recentTransactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có giao dịch.</p>
          ) : (
            data.recentTransactions.map((item) => (
              <div key={item.id} className="flex items-center gap-3">
                <span
                  className="flex size-9 items-center justify-center rounded-full"
                  style={{ color: item.categoryColor, backgroundColor: `${item.categoryColor}22` }}
                >
                  <AppIcon name={item.categoryIcon ?? "MdSwapHoriz"} className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {item.type === "transfer"
                      ? `${item.fromWalletName} → ${item.toWalletName}`
                      : item.categoryName}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(item.occurredAt)}</p>
                </div>
                <p
                  className={
                    item.type === "income"
                      ? "font-semibold text-emerald-600"
                      : item.type === "expense"
                        ? "font-semibold text-rose-600"
                        : "font-semibold"
                  }
                >
                  {item.type === "income" ? "+" : item.type === "expense" ? "-" : ""}
                  {formatVnd(item.amount)}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ title, value }: { title: string; value: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-xl font-semibold">{value}</CardContent>
    </Card>
  );
}
