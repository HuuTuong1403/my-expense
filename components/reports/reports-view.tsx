"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Download } from "lucide-react";
import { getReportData } from "@/actions/dashboard";
import { DateRangePicker } from "@/components/date-range-picker";
import { PageHeader } from "@/components/layout/page-header";
import { PeriodChip } from "@/components/period-chip";
import { CategoryShareCard } from "@/components/reports/category-share-card";
import { TrendCard } from "@/components/reports/trend-card";
import { SummaryStrip } from "@/components/summary-strip";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { WalletSwitcher } from "@/components/wallets/wallet-switcher";
import type { PeriodFilter } from "@/types";

export function ReportsView() {
  const [period, setPeriod] = useState<PeriodFilter>("this-month");
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const [mode, setMode] = useState<"bar" | "line">("bar");
  const { selectedWalletId } = useSelectedWallet();

  const query = useQuery({
    queryKey: ["reports", period, from, to, selectedWalletId],
    queryFn: () => getReportData(period, from, to, selectedWalletId),
    placeholderData: keepPreviousData,
  });

  const data = query.data;
  const exportUrl = (fileFormat: "xlsx" | "csv") => {
    const params = new URLSearchParams({ period, format: fileFormat });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (selectedWalletId) params.set("walletId", selectedWalletId);
    return `/api/export/transactions?${params.toString()}`;
  };
  // A single month would be one lonely column, so show how it compares.
  const byPeriod = (data?.monthlyTrend.length ?? 0) > 1;

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Báo cáo" back>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Xuất báo cáo">
              <Download />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem asChild>
              <a href={exportUrl("xlsx")}>Xuất Excel</a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={exportUrl("csv")}>Xuất CSV</a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        <PeriodChip value={period} onChange={setPeriod} />
        <WalletSwitcher />
        {period === "custom" ? (
          <div className="w-full sm:w-auto">
            <DateRangePicker
              from={from ? new Date(from) : undefined}
              to={to ? new Date(to) : undefined}
              onChange={(range) => {
                setFrom(range.from ? format(range.from, "yyyy-MM-dd") : undefined);
                setTo(range.to ? format(range.to, "yyyy-MM-dd") : undefined);
              }}
            />
          </div>
        ) : null}
      </div>
      <SummaryStrip
        items={[
          { label: "Thu", amount: data?.totalIncome ?? 0, tone: "income" },
          { label: "Chi", amount: data?.totalExpense ?? 0, tone: "expense" },
          { label: "Còn lại", amount: data?.netCashFlow ?? 0 },
        ]}
      />
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-2 lg:items-start">
        <CategoryShareCard title="Chi theo danh mục" data={data?.expenseByCategory ?? []} />
        <CategoryShareCard title="Thu theo danh mục" data={data?.incomeByCategory ?? []} />
        <div className="lg:col-span-2">
          <TrendCard
            title={byPeriod ? "Thu chi theo tháng" : "6 tháng gần nhất"}
            data={(byPeriod ? data?.monthlyTrend : data?.recentTrend) ?? []}
            mode={mode}
            action={
              <Tabs value={mode} onValueChange={(value) => setMode(value as "bar" | "line")}>
                <TabsList>
                  <TabsTrigger value="bar">Cột</TabsTrigger>
                  <TabsTrigger value="line">Đường</TabsTrigger>
                </TabsList>
              </Tabs>
            }
          />
        </div>
      </div>
    </div>
  );
}
