import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listBudgetsAction } from "@/actions/budgets";
import { getDashboardSummary, getReportData } from "@/actions/dashboard";
import {
  bulkUpdateTransactionsAction,
  deleteTransactionsAction,
  getCalendarStatsAction,
  getTransactionTotalsAction,
  listTransactionIdsByDayAction,
  listTransactionsAction,
  updateTransactionAction,
} from "@/actions/transactions";
import { createDebt, payDebt } from "@/lib/debt-records";
import { Budget } from "@/models/budget";
import { DeletedTransaction } from "@/models/deleted-transaction";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import { seed, startDb, stopDb } from "./setup";

const signedIn = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: signedIn.userId } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const today = "2026-12-28";
const locked = { success: false, error: "Hãy sửa hoặc xoá ở trang Ghi nợ" };
let owner: Awaited<ReturnType<typeof seed>>;

const add = (type: "income" | "expense", amount: number) =>
  Transaction.create({
    userId: owner.userId,
    type,
    amount,
    walletId: owner.walletId,
    categoryId: type === "income" ? owner.incomeId : owner.expenseId,
    occurredAt: new Date("2026-12-20T03:00:00Z"),
    note: "Thường",
  });

/** Lends 500.000 and gets 200.000 of it back today. */
async function lendAndGetPaid(): Promise<string[]> {
  const id = await createDebt(owner.userId, {
    direction: "lend",
    person: "Lan",
    amount: 500_000,
    date: today,
    dueDate: null,
    walletId: owner.walletId,
    note: "",
  });
  expect(
    await payDebt(
      { userId: owner.userId, id },
      { paidAmount: 0, amount: 200_000, date: today, walletId: owner.walletId },
    ),
  ).toBe("ok");
  const rows = await Transaction.find({ userId: owner.userId, type: "debt" }).sort({ _id: 1 });
  return rows.map((row) => String(row._id));
}

const filters = () => ({ period: "this-month" as const });

async function figures() {
  const calendar = await getCalendarStatsAction({ from: "2026-12-01", to: "2026-12-31" });
  const dashboard = await getDashboardSummary();
  const report = await getReportData("this-month");
  const budgets = await listBudgetsAction({ year: 2026, month: 12 });
  if (!calendar.success || !budgets.success) throw new Error("query failed");
  return {
    totals: await getTransactionTotalsAction(filters()),
    // The calendar only shows days with thu or chi.
    calendar: calendar.data!.filter((day) => day.income > 0 || day.expense > 0),
    dashboard: {
      monthIncome: dashboard.monthIncome,
      monthExpense: dashboard.monthExpense,
      expenseByCategory: dashboard.expenseByCategory,
      incomeByCategory: dashboard.incomeByCategory,
      monthlyTrend: dashboard.monthlyTrend,
    },
    report,
    spent: budgets.data!.items.map((item) => [item.categoryId, item.spent]),
  };
}

async function list(extra: Record<string, unknown>) {
  const result = await listTransactionsAction({ ...filters(), ...extra });
  if (!result.success) throw new Error("list failed");
  return result.data!.items;
}

const snapshot = async () => ({
  rows: await Transaction.find().sort({ _id: 1 }).lean(),
  wallets: await Wallet.find().sort({ _id: 1 }).lean(),
  copies: await DeletedTransaction.countDocuments(),
});

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
  signedIn.userId = owner.userId;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${today}T05:00:00Z`) });
});
afterEach(() => vi.useRealTimers());

describe("debts in totals", () => {
  it("leaves thu, chi and budgets alone", async () => {
    await add("income", 1_000_000);
    await add("expense", 300_000);
    await Budget.create({
      userId: owner.userId,
      categoryId: owner.expenseId,
      year: 2026,
      month: 12,
      amount: 2_000_000,
    });
    const before = await figures();

    await lendAndGetPaid();

    expect(await figures()).toEqual(before);
    expect(before.totals).toEqual({
      success: true,
      data: { income: 1_000_000, expense: 300_000 },
    });
  });
});

describe("debts in the list", () => {
  it("is found by wallet and by the person's name", async () => {
    await add("expense", 300_000);
    const ids = await lendAndGetPaid();

    const byWallet = await list({ walletId: owner.walletId });
    expect(byWallet.map((item) => item.id)).toEqual(expect.arrayContaining(ids));
    const byName = await list({ keyword: "Lan" });
    expect(byName.map((item) => item.id).sort()).toEqual([...ids].sort());
  });

  it("is left out when a whole day is ticked", async () => {
    await lendAndGetPaid();
    const normal = await add("expense", 300_000);
    await Transaction.updateOne({ _id: normal._id }, { occurredAt: new Date() });

    expect(await listTransactionIdsByDayAction({ ...filters(), date: today })).toEqual({
      success: true,
      data: [String(normal._id)],
    });
  });
});

describe("debt transactions are locked on the transactions page", () => {
  it("cannot be edited", async () => {
    const [id] = await lendAndGetPaid();
    const before = await snapshot();

    expect(
      await updateTransactionAction({
        id,
        type: "expense",
        amount: 1,
        walletId: owner.walletId,
        categoryId: owner.expenseId,
        occurredAt: new Date().toISOString(),
      }),
    ).toEqual(locked);
    expect(await snapshot()).toEqual(before);
  });

  it("cannot be bulk edited, alone or with others", async () => {
    const ids = await lendAndGetPaid();
    const normal = await add("expense", 300_000);
    const before = await snapshot();

    for (const chosen of [ids, [String(normal._id), ids[0]]]) {
      for (const change of [
        { note: { mode: "replace", text: "Sửa" } },
        { date: "2026-12-01" },
        { categoryId: owner.expenseId },
      ]) {
        expect(await bulkUpdateTransactionsAction({ ids: chosen, ...change })).toEqual(locked);
      }
    }
    expect(await snapshot()).toEqual(before);
  });

  it("cannot be deleted, alone or with others", async () => {
    const ids = await lendAndGetPaid();
    const normal = await add("expense", 300_000);
    const before = await snapshot();

    expect(await deleteTransactionsAction({ ids: [ids[0]] })).toEqual(locked);
    expect(await deleteTransactionsAction({ ids: [String(normal._id), ids[1]] })).toEqual(locked);
    expect(await snapshot()).toEqual(before);
  });
});
