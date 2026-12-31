"use client";

import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChartPie, Search } from "lucide-react";
import { getDashboardSummary } from "@/actions/dashboard";
import { BudgetBar } from "@/components/budgets/budget-bar";
import { DailyBudgetCard } from "@/components/budgets/daily-budget-card";
import { DebtDueCard } from "@/components/debts/debt-due-card";
import { InstallmentPendingCard } from "@/components/installments/installment-pending-card";
import { PageHeader } from "@/components/layout/page-header";
import { RecurringPendingCard } from "@/components/recurring/recurring-pending-card";
import { CategoryShareCard } from "@/components/reports/category-share-card";
import { TrendCard } from "@/components/reports/trend-card";
import { SectionTitle, sectionLinkClass } from "@/components/section-title";
import { QuickRecordSection } from "@/components/templates/quick-record-section";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { WalletSwitcher } from "@/components/wallets/wallet-switcher";
import { budgetLevel, daysLeftInMonth, perDay } from "@/lib/budget-plan";
import { currentYearMonth, toVnDateKey } from "@/lib/date-range";
import { formatDayLabel, formatTime, formatVnd } from "@/lib/format";
import type { BudgetClient, DashboardSummary, TransactionClient } from "@/types";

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
  const { year, month } = currentYearMonth();
  const today = toVnDateKey(new Date());

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Tổng quan" subtitle={formatDayLabel(today)}>
        <Button variant="outline" size="icon" className="hidden md:inline-flex" asChild>
          <Link href="/transactions?search=1" aria-label="Tìm giao dịch">
            <Search />
          </Link>
        </Button>
        <Button variant="outline" size="icon" className="md:hidden" asChild>
          <Link href="/reports" aria-label="Báo cáo">
            <ChartPie />
          </Link>
        </Button>
      </PageHeader>

      {/* One column on mobile in the drawn order; two columns from xl up. */}
      <div className="grid grid-cols-1 gap-4 md:gap-5 xl:grid-cols-[minmax(0,1fr)_23.75rem] xl:items-start">
        <div className="contents xl:block xl:space-y-5">
          <section className="order-1 rounded-3xl bg-hero p-5 pt-3.5 text-hero-foreground">
            <WalletSwitcher variant="hero" />
            <p className="mt-1.5 text-[2rem] leading-10 font-bold break-words sm:text-4xl sm:leading-11">
              {formatVnd(wallet ? wallet.currentBalance : data.totalAvailable)}
            </p>
            <p className="text-[0.8125rem] font-medium text-hero-muted">
              {wallet ? "Số dư ví" : "Tài sản khả dụng"}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <HeroStat label={`Thu tháng ${month}`} amount={data.monthIncome} />
              <HeroStat label={`Chi tháng ${month}`} amount={data.monthExpense} />
            </div>
          </section>
          <div className="order-6 grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-2 lg:items-start">
            <CategoryShareCard title="Chi theo danh mục" data={data.expenseByCategory} limit={5} />
            <TrendCard title="6 tháng gần nhất" data={data.monthlyTrend} />
          </div>
          <RecentTransactions items={data.recentTransactions} today={today} />
        </div>
        <div className="contents xl:block xl:space-y-5">
          <div className="order-2 empty:hidden">
            <RecurringPendingCard />
          </div>
          <div className="order-2 empty:hidden">
            <InstallmentPendingCard />
          </div>
          <div className="order-2 empty:hidden">
            <DebtDueCard />
          </div>
          <div className="order-3 empty:hidden">
            <QuickRecordSection />
          </div>
          <div className="order-3 empty:hidden">
            <DailyBudgetCard items={data.budgets} year={year} month={month} />
          </div>
          <BudgetAlerts
            items={data.budgets}
            days={daysLeftInMonth(year, month, today) ?? 1}
          />
        </div>
      </div>
    </div>
  );
}

function HeroStat({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="min-w-0">
      <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-hero-muted">{label}</p>
      <p className="text-[0.9375rem] leading-[1.375rem] font-semibold break-words">
        {formatVnd(amount)}
      </p>
    </div>
  );
}

function RecentTransactions({ items, today }: { items: TransactionClient[]; today: string }) {
  const todays = items.filter((item) => toVnDateKey(item.occurredAt) === today);
  const shown = todays.length > 0 ? todays : items.slice(0, 5);

  return (
    <section className="order-4 space-y-3">
      <SectionTitle
        title={todays.length > 0 ? "Hôm nay" : "Gần đây"}
        action={
          <Link href="/transactions" className={sectionLinkClass}>
            Xem tất cả
          </Link>
        }
      />
      <Card className="gap-0 py-1">
        {shown.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            Chưa có giao dịch. Bấm “Thêm giao dịch” để bắt đầu.
          </p>
        ) : (
          shown.map((item) => (
            <TransactionRow
              key={item.id}
              item={item}
              when={
                todays.length > 0
                  ? formatTime(item.occurredAt)
                  : formatDayLabel(toVnDateKey(item.occurredAt), today)
              }
            />
          ))
        )}
      </Card>
    </section>
  );
}

/** Budgets at 80% or more, the fullest first. */
function BudgetAlerts({ items, days }: { items: BudgetClient[]; days: number }) {
  const alerts = items
    .filter((item) => item.amount > 0 && budgetLevel(item.spent, item.amount) !== "ok")
    .sort((a, b) => b.spent / b.amount - a.spent / a.amount)
    .slice(0, 4);
  if (alerts.length === 0) {
    return null;
  }

  return (
    <Card className="order-5 gap-3 p-4">
      <SectionTitle
        title="Ngân sách cần chú ý"
        action={
          <Link href="/budgets" className={sectionLinkClass}>
            Tất cả
          </Link>
        }
      />
      {alerts.map((item) => {
        const remaining = item.amount - item.spent;
        return (
          <div key={item.categoryId} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-[0.9375rem] font-semibold">{item.categoryName}</p>
              <p
                className={
                  remaining < 0
                    ? "shrink-0 text-[0.8125rem] font-medium text-expense"
                    : "shrink-0 text-[0.8125rem] font-medium text-muted-foreground"
                }
              >
                {remaining < 0
                  ? `Vượt ${formatVnd(-remaining)}`
                  : `Còn ${formatVnd(perDay(remaining, days))} mỗi ngày`}
              </p>
            </div>
            <BudgetBar spent={item.spent} amount={item.amount} />
          </div>
        );
      })}
    </Card>
  );
}
