"use server";

import mongoose from "mongoose";
import { requireUserId } from "@/lib/session";
import { getWalletTotals } from "@/actions/wallets";
import { listBudgetsAction } from "@/actions/budgets";
import { Transaction } from "@/models/transaction";
import { Category } from "@/models/category";
import { hydrateTransactions } from "@/lib/transaction-query";
import { currentYearMonth, getMonthRange, getPeriodRange } from "@/lib/date-range";
import { fillMonths, monthsEndingAt, type MonthTotalRow } from "@/lib/month-series";
import { walletInOutMatch, walletMatch } from "@/lib/wallet-filter";
import type { DashboardSummary, PeriodFilter } from "@/types";

const TREND_MONTHS = 6;

/** Thu/chi of the last six months (Vietnam time), including months with nothing. */
async function recentMonthlyTrend(
  uid: mongoose.Types.ObjectId,
  byWallet: ReturnType<typeof walletMatch>,
) {
  const months = monthsEndingAt(currentYearMonth(), TREND_MONTHS);
  const first = months[0];
  const rows = await Transaction.aggregate<MonthTotalRow>([
    {
      $match: {
        userId: uid,
        type: { $in: ["income", "expense"] },
        ...byWallet,
        occurredAt: {
          $gte: getMonthRange(first.year, first.month).from,
          $lte: getPeriodRange("this-month").to,
        },
      },
    },
    { $group: { _id: monthGroup, total: { $sum: "$amount" } } },
  ]);
  return fillMonths(months, rows);
}

const monthGroup = {
  year: { $year: { date: "$occurredAt", timezone: "Asia/Ho_Chi_Minh" } },
  month: { $month: { date: "$occurredAt", timezone: "Asia/Ho_Chi_Minh" } },
  type: "$type",
};

/** walletId "" (or anything not a string) = all wallets. */
export async function getDashboardSummary(
  walletId?: unknown,
): Promise<DashboardSummary> {
  const userId = await requireUserId();
  const wallet = typeof walletId === "string" ? walletId : "";
  const byWallet = walletMatch(wallet);
  const { wallets, totalAvailable, creditDebt } = await getWalletTotals();
  const range = getPeriodRange("this-month");
  const uid = new mongoose.Types.ObjectId(userId);

  const [recent, incomeAgg, expenseAgg, monthlyTrend] = await Promise.all([
    Transaction.find({ userId, ...walletInOutMatch(wallet) })
      .sort({ occurredAt: -1, _id: -1 })
      .limit(8)
      .lean(),
    Transaction.aggregate([
      {
        $match: {
          userId: uid,
          type: "income",
          ...byWallet,
          occurredAt: { $gte: range.from, $lte: range.to },
        },
      },
      { $group: { _id: "$categoryId", total: { $sum: "$amount" } } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          userId: uid,
          type: "expense",
          ...byWallet,
          occurredAt: { $gte: range.from, $lte: range.to },
        },
      },
      { $group: { _id: "$categoryId", total: { $sum: "$amount" } } },
    ]),
    recentMonthlyTrend(uid, byWallet),
  ]);

  const categories = await Category.find({ userId }).lean();
  const categoryMap = new Map(
    categories.map((item) => [String(item._id), item]),
  );

  function mapPie(rows: { _id: unknown; total: number }[]) {
    return rows.map((row) => {
      const category = row._id ? categoryMap.get(String(row._id)) : undefined;
      return {
        name: category?.name ?? "Khác",
        value: row.total,
        color: category?.color ?? "#64748b",
      };
    });
  }

  const monthIncome = incomeAgg.reduce((sum, row) => sum + row.total, 0);
  const monthExpense = expenseAgg.reduce((sum, row) => sum + row.total, 0);
  const budgetsResult = await listBudgetsAction(currentYearMonth());

  return {
    totalAvailable,
    creditDebt,
    monthIncome,
    monthExpense,
    netCashFlow: monthIncome - monthExpense,
    wallets,
    recentTransactions: await hydrateTransactions(
      userId,
      recent as Record<string, unknown>[],
    ),
    budgets: budgetsResult.success ? (budgetsResult.data?.items ?? []) : [],
    expenseByCategory: mapPie(expenseAgg),
    incomeByCategory: mapPie(incomeAgg),
    monthlyTrend,
  };
}

export async function getReportData(
  period: PeriodFilter,
  from?: string,
  to?: string,
  walletId?: unknown,
) {
  const userId = await requireUserId();
  const byWallet = walletMatch(typeof walletId === "string" ? walletId : "");
  const uid = new mongoose.Types.ObjectId(userId);
  const range = getPeriodRange(period, from, to);
  const dateFilter =
    range.from || range.to
      ? {
          occurredAt: {
            ...(range.from ? { $gte: range.from } : {}),
            ...(range.to ? { $lte: range.to } : {}),
          },
        }
      : {};

  const [incomeAgg, expenseAgg, series, recentTrend] = await Promise.all([
    Transaction.aggregate([
      { $match: { userId: uid, type: "income", ...byWallet, ...dateFilter } },
      { $group: { _id: "$categoryId", total: { $sum: "$amount" } } },
    ]),
    Transaction.aggregate([
      { $match: { userId: uid, type: "expense", ...byWallet, ...dateFilter } },
      { $group: { _id: "$categoryId", total: { $sum: "$amount" } } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          userId: uid,
          type: { $in: ["income", "expense"] },
          ...byWallet,
          ...dateFilter,
        },
      },
      {
        $group: {
          _id: monthGroup,
          total: { $sum: "$amount" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    recentMonthlyTrend(uid, byWallet),
  ]);

  const categories = await Category.find({ userId }).lean();
  const categoryMap = new Map(
    categories.map((item) => [String(item._id), item]),
  );

  function mapPie(rows: { _id: unknown; total: number }[]) {
    return rows.map((row) => {
      const category = row._id ? categoryMap.get(String(row._id)) : undefined;
      return {
        name: category?.name ?? "Khác",
        value: row.total,
        color: category?.color ?? "#64748b",
      };
    });
  }

  const monthIncome = incomeAgg.reduce((sum, row) => sum + row.total, 0);
  const monthExpense = expenseAgg.reduce((sum, row) => sum + row.total, 0);

  const keySet = new Map<
    string,
    { label: string; income: number; expense: number }
  >();
  for (const row of series) {
    const label = `${row._id.month}/${row._id.year}`;
    const current = keySet.get(label) ?? { label, income: 0, expense: 0 };
    if (row._id.type === "income") {
      current.income = row.total;
    } else {
      current.expense = row.total;
    }
    keySet.set(label, current);
  }

  return {
    incomeByCategory: mapPie(incomeAgg),
    expenseByCategory: mapPie(expenseAgg),
    monthlyTrend: Array.from(keySet.values()),
    recentTrend,
    totalIncome: monthIncome,
    totalExpense: monthExpense,
    netCashFlow: monthIncome - monthExpense,
  };
}
