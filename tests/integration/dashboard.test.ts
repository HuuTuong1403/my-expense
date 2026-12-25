import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listBudgetsAction } from "@/actions/budgets";
import { getDashboardSummary, getReportData } from "@/actions/dashboard";
import { Budget } from "@/models/budget";
import { Transaction } from "@/models/transaction";
import { seed, startDb, stopDb } from "./setup";

const signedIn = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: signedIn.userId } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let owner: Awaited<ReturnType<typeof seed>>;

const spend = (amount: number, occurredAt: string) =>
  Transaction.create({
    userId: owner.userId,
    type: "expense",
    amount,
    walletId: owner.walletId,
    categoryId: owner.expenseId,
    occurredAt: new Date(occurredAt),
  });

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
  signedIn.userId = owner.userId;
  // Vercel runs in UTC.
  vi.stubEnv("TZ", "UTC");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-02-10T03:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("six-month trend", () => {
  it("crosses the year and puts an early-morning entry in its Vietnam month", async () => {
    await spend(100, "2026-12-15T03:00:00Z");
    // 1 February 2027, 00:30 in Vietnam
    await spend(200, "2027-01-31T17:30:00Z");
    // Before the six months
    await spend(999, "2026-08-31T16:59:00Z");

    const expected = [
      { label: "T9", income: 0, expense: 0 },
      { label: "T10", income: 0, expense: 0 },
      { label: "T11", income: 0, expense: 0 },
      { label: "T12", income: 0, expense: 100 },
      { label: "T1", income: 0, expense: 0 },
      { label: "T2", income: 0, expense: 200 },
    ];
    expect((await getDashboardSummary()).monthlyTrend).toEqual(expected);
    expect((await getReportData("this-month")).recentTrend).toEqual(expected);
  });
});

describe("listBudgetsAction", () => {
  it("counts spending by the Vietnam month", async () => {
    await Budget.create({
      userId: owner.userId,
      categoryId: owner.expenseId,
      year: 2027,
      month: 2,
      amount: 1000,
    });
    await spend(200, "2027-01-31T17:30:00Z");
    const result = await listBudgetsAction({ year: 2027, month: 2 });
    expect(result.success && result.data?.items[0]).toMatchObject({ amount: 1000, spent: 200 });
  });
});
