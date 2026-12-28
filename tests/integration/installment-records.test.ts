import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recordPeriod, settle, type InstallmentDoc } from "@/lib/installment-records";
import { Installment } from "@/models/installment";
import { Transaction } from "@/models/transaction";
import { balanceOf, createInstallment, seed, startDb, stopDb } from "./setup";

let owner: Awaited<ReturnType<typeof seed>>;
let doc: InstallmentDoc;
let ref: { userId: string; id: string };

async function create(extra: Parameters<typeof createInstallment>[1] = {}) {
  doc = await createInstallment(owner, extra);
  ref = { userId: owner.userId, id: String(doc._id) };
}

const rowsOf = () => Transaction.find({ installmentId: doc._id }).lean();
const stored = () => Installment.findById(doc._id).lean();

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
  await create();
});

describe("recordPeriod", () => {
  it("records the period once when confirmed twice at the same time", async () => {
    const results = await Promise.all([recordPeriod(ref, 4), recordPeriod(ref, 4)]);
    expect(results.sort()).toEqual(["already-done", "created"]);
    const rows = await rowsOf();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: "expense",
      amount: 1_000_000,
      installmentPeriod: 4,
      note: "iPhone 17 (kỳ 4/12)",
      occurredAt: new Date("2026-12-15T08:00:00+07:00"),
    });
    expect(String(rows[0].userId)).toBe(owner.userId);
    expect(String(rows[0].walletId)).toBe(owner.walletId);
    expect(String(rows[0].categoryId)).toBe(owner.expenseId);
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
    expect((await stored())?.paidCount).toBe(4);
  });

  it("uses the edited amount and date", async () => {
    await recordPeriod(ref, 4, { amount: 1_200_000, date: "2026-12-20" });
    expect((await rowsOf())[0]).toMatchObject({
      amount: 1_200_000,
      occurredAt: new Date("2026-12-20T08:00:00+07:00"),
    });
    expect(await balanceOf(owner.walletId)).toBe(8_800_000);
  });

  it("refuses a period that is not the next one", async () => {
    expect(await recordPeriod(ref, 3)).toBe("already-done");
    expect(await recordPeriod(ref, 5)).toBe("already-done");
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);
  });

  it("completes on the last period", async () => {
    await create({ paidCount: 11 });
    await recordPeriod(ref, 12);
    expect(await stored()).toMatchObject({
      paidCount: 12,
      status: "completed",
      settledDate: null,
    });
  });

  it("reports a transaction left from the same period", async () => {
    await recordPeriod(ref, 4);
    await Installment.updateOne({ _id: doc._id }, { paidCount: 3 });
    expect(await recordPeriod(ref, 4)).toBe("has-transaction");
    expect((await stored())?.paidCount).toBe(3);
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  });

  it("does nothing for another user's installment", async () => {
    const other = await seed();
    expect(await recordPeriod({ ...ref, userId: other.userId }, 4)).toBe("already-done");
    expect(await rowsOf()).toHaveLength(0);
  });
});

describe("settle", () => {
  const payoff = { paidCount: 3, amount: 9_100_000, date: "2026-12-20" };

  it("settles early with one transaction", async () => {
    expect(await settle(ref, payoff)).toBe("created");
    expect(await stored()).toMatchObject({
      paidCount: 3,
      status: "completed",
      settledDate: "2026-12-20",
    });
    expect((await rowsOf())[0]).toMatchObject({
      amount: 9_100_000,
      installmentPeriod: 4,
      note: "iPhone 17 (tất toán)",
    });
    expect(await balanceOf(owner.walletId)).toBe(900_000);
    expect(await recordPeriod(ref, 4)).toBe("already-done");
    expect(await settle(ref, payoff)).toBe("already-done");
    expect(await rowsOf()).toHaveLength(1);
  });

  it("reports a transaction left from the period it would book", async () => {
    await recordPeriod(ref, 4);
    await Installment.updateOne({ _id: doc._id }, { paidCount: 3 });
    expect(await settle(ref, payoff)).toBe("has-transaction");
    expect(await stored()).toMatchObject({ status: "active", paidCount: 3, settledDate: null });
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  });

  it("refuses when a period was paid since the caller read it", async () => {
    await recordPeriod(ref, 4);
    expect(await settle(ref, payoff)).toBe("already-done");
    expect((await stored())?.status).toBe("active");
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  });

  it("does nothing for another user's installment", async () => {
    const other = await seed();
    expect(await settle({ ...ref, userId: other.userId }, payoff)).toBe("already-done");
    expect(await rowsOf()).toHaveLength(0);
  });
});
