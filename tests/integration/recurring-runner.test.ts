import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyBalanceDelta } from "@/lib/balance";
import { recordOccurrence, runDueRules, skipOccurrence } from "@/lib/recurring-runner";
import { Category } from "@/models/category";
import { RecurringRule } from "@/models/recurring-rule";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import { balanceOf, createRule, reloadRule, seed, startDb, stopDb } from "./setup";

vi.mock("@/lib/balance", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/balance")>();
  return { ...original, applyBalanceDelta: vi.fn(original.applyBalanceDelta) };
});

const today = "2026-12-25";
let owner: Awaited<ReturnType<typeof seed>>;

const run = (deadline = Date.now() + 60_000) =>
  runDueRules({ userId: owner.userId, today, deadline });
const recorded = () =>
  Transaction.find({ userId: owner.userId }).sort({ occurredAt: 1 }).lean();

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
});
afterEach(() => vi.restoreAllMocks());

describe("runDueRules", () => {
  it("records every missed period on its own date", async () => {
    const rule = await createRule(owner);

    expect(await run()).toEqual({ created: 3, paused: 0, failed: 0 });

    const rows = await recorded();
    expect(rows.map((row) => row.recurringDate)).toEqual([
      "2026-10-01",
      "2026-11-01",
      "2026-12-01",
    ]);
    expect(rows[0]).toMatchObject({ type: "expense", amount: 100_000, note: "Tiền nhà" });
    expect(rows[0].occurredAt.toISOString()).toBe("2026-10-01T01:00:00.000Z");
    expect(String(rows[0].recurringId)).toBe(String(rule._id));
    expect(String(rows[0].categoryId)).toBe(owner.expenseId);
    expect(await balanceOf(owner.walletId)).toBe(9_700_000);
    expect((await reloadRule(rule._id)).nextDate).toBe("2027-01-01");
  });

  it("income adds to the wallet", async () => {
    await createRule(owner, {
      type: "income",
      categoryId: owner.incomeId,
      startDate: "2026-12-01",
      nextDate: "2026-12-01",
    });
    await run();
    expect(await balanceOf(owner.walletId)).toBe(10_100_000);
  });

  it("five parallel runs record each period once", async () => {
    await createRule(owner);
    const results = await Promise.all([run(), run(), run(), run(), run()]);

    expect(await recorded()).toHaveLength(3);
    expect(await balanceOf(owner.walletId)).toBe(9_700_000);
    expect(results.reduce((sum, item) => sum + item.created, 0)).toBe(3);
    expect(results.reduce((sum, item) => sum + item.failed, 0)).toBe(0);
  });

  it("running again creates nothing", async () => {
    await createRule(owner);
    await run();
    expect(await run()).toEqual({ created: 0, paused: 0, failed: 0 });
  });

  it("leaves confirm and paused rules alone", async () => {
    await createRule(owner, { mode: "confirm" });
    await createRule(owner, { status: "paused" });
    expect((await run()).created).toBe(0);
    expect(await recorded()).toHaveLength(0);
  });

  it.each([
    [
      "whose wallet is archived",
      "wallet",
      () => Wallet.updateOne({ _id: owner.walletId }, { isArchived: true }),
    ],
    ["whose wallet is gone", "wallet", () => Wallet.deleteOne({ _id: owner.walletId })],
    ["whose category is gone", "category", () => Category.deleteOne({ _id: owner.expenseId })],
    [
      "whose category changed kind",
      "category",
      () => Category.updateOne({ _id: owner.expenseId }, { kind: "income" }),
    ],
  ])("pauses a rule %s", async (_name, issue, breakIt) => {
    const rule = await createRule(owner);
    await breakIt();

    expect(await run()).toEqual({ created: 0, paused: 1, failed: 0 });
    expect(await reloadRule(rule._id)).toMatchObject({
      status: "paused",
      issue,
      nextDate: "2026-10-01",
    });
    expect(await recorded()).toHaveLength(0);
  });

  it("a failing rule does not stop the others", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = await createRule(owner);
    await Transaction.create({
      userId: owner.userId,
      type: "expense",
      amount: 1,
      walletId: owner.walletId,
      categoryId: owner.expenseId,
      occurredAt: new Date(),
      recurringId: broken._id,
      recurringDate: "2026-10-01",
    });
    const healthy = await createRule(owner, {
      startDate: "2026-12-01",
      nextDate: "2026-12-01",
    });

    expect(await run()).toEqual({ created: 1, paused: 0, failed: 1 });
    expect((await reloadRule(broken._id)).nextDate).toBe("2026-10-01");
    expect((await reloadRule(healthy._id)).nextDate).toBe("2027-01-01");
  });

  it("stops at the deadline", async () => {
    await createRule(owner);
    expect(await run(Date.now() - 1)).toEqual({ created: 0, paused: 0, failed: 0 });
  });

  it("limits to one user when userId is given", async () => {
    const other = await createRule(await seed());
    await run();
    expect((await reloadRule(other._id)).nextDate).toBe("2026-10-01");
  });
});

describe("recordOccurrence", () => {
  it("rolls back when the balance update fails", async () => {
    const rule = await createRule(owner);
    vi.mocked(applyBalanceDelta).mockRejectedValueOnce(new Error("boom"));

    await expect(recordOccurrence(rule, "2026-10-01")).rejects.toThrow("boom");
    expect(await recorded()).toHaveLength(0);
    expect((await reloadRule(rule._id)).nextDate).toBe("2026-10-01");
  });

  it("overrides amount and date", async () => {
    const rule = await createRule(owner, { mode: "confirm" });
    const occurredAt = new Date("2026-10-03T01:00:00Z");

    expect(await recordOccurrence(rule, "2026-10-01", { amount: 150_000, occurredAt })).toBe(
      "created",
    );
    const [row] = await recorded();
    expect(row).toMatchObject({ amount: 150_000, occurredAt, recurringDate: "2026-10-01" });
    expect(await balanceOf(owner.walletId)).toBe(9_850_000);
  });

  it("does nothing for a deleted rule", async () => {
    const rule = await createRule(owner);
    await RecurringRule.deleteOne({ _id: rule._id });
    expect(await recordOccurrence(rule, "2026-10-01")).toBe("already-done");
    expect(await recorded()).toHaveLength(0);
  });
});

describe("skipOccurrence", () => {
  it("moves to the next period without a transaction, once", async () => {
    const rule = await createRule(owner, { mode: "confirm" });
    expect(await skipOccurrence(rule, "2026-10-01")).toBe("skipped");
    expect(await skipOccurrence(rule, "2026-10-01")).toBe("already-done");
    expect((await reloadRule(rule._id)).nextDate).toBe("2026-11-01");
    expect(await recorded()).toHaveLength(0);
  });
});
