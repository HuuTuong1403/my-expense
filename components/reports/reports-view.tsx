"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateRangePicker } from "@/components/date-range-picker";
import { FinanceCharts } from "@/components/reports/finance-charts";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { getReportData } from "@/actions/dashboard";
import { PERIOD_LABEL, formatVnd } from "@/lib/format";
import type { PeriodFilter } from "@/types";
import { format } from "date-fns";

export function ReportsView() {
  const [period, setPeriod] = useState<PeriodFilter>("this-month");
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const [mode, setMode] = useState<"bar" | "line">("bar");
  const { selectedWalletId } = useSelectedWallet();

  const query = useQuery({
    queryKey: ["reports", period, from, to, selectedWalletId],
    queryFn: () => getReportData(period, from, to, selectedWalletId),
  });

  const data = query.data;
  const exportParams = new URLSearchParams({ period, format: "xlsx" });
  if (from) exportParams.set("from", from);
  if (to) exportParams.set("to", to);
  if (selectedWalletId) exportParams.set("walletId", selectedWalletId);

  return (
    <div className="space-y-4">
      <div className="grid gap-2 md:grid-cols-3">
        <Select value={period} onValueChange={(value) => setPeriod(value as PeriodFilter)}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(PERIOD_LABEL).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {period === "custom" ? (
          <DateRangePicker
            from={from ? new Date(from) : undefined}
            to={to ? new Date(to) : undefined}
            onChange={(range) => {
              setFrom(range.from ? format(range.from, "yyyy-MM-dd") : undefined);
              setTo(range.to ? format(range.to, "yyyy-MM-dd") : undefined);
            }}
          />
        ) : null}
        <Select value={mode} onValueChange={(value) => setMode(value as "bar" | "line")}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="bar">Biểu đồ cột</SelectItem>
            <SelectItem value="line">Biểu đồ đường</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <a href={`/api/export/transactions?${exportParams.toString()}`}>Xuất Excel</a>
        </Button>
        <Button asChild variant="outline">
          <a href={`/api/export/transactions?${exportParams.toString()}&format=csv`}>Xuất CSV</a>
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat title="Tổng thu" value={formatVnd(data?.totalIncome ?? 0)} />
        <Stat title="Tổng chi" value={formatVnd(data?.totalExpense ?? 0)} />
        <Stat title="Dòng tiền ròng" value={formatVnd(data?.netCashFlow ?? 0)} />
      </div>
      <FinanceCharts
        expenseByCategory={data?.expenseByCategory ?? []}
        incomeByCategory={data?.incomeByCategory ?? []}
        monthlyTrend={data?.monthlyTrend ?? []}
        mode={mode}
      />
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
