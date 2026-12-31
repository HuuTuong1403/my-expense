import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createDebt,
  payDebt,
  removeDebt,
  removePayment,
  updateDebt,
  type DebtFields,
  type DebtRef,
} from "@/lib/debt-records";
import { Debt } from "@/models/debt";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import type { DebtDirection } from "@/types";
import { balanceOf, seed, startDb, stopDb } from "./setup";

let owner: Awaited<ReturnType<typeof seed>>;
let bankId: string;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
  const bank = await Wallet.create({
    userId: owner.userId,
    name: "Vietcombank",
    type: "bank",
    initialBalance: 5_000_000,
    currentBalance: 5_000_000,
  });
  bankId = String(bank._id);
});

function fields(extra: Partial<DebtFields> = {}): DebtFields {
  return {
    person: "Lan",
    amount: 5_000_000,
    date: "2026-10-01",
    dueDate: null,
    walletId: owner.walletId,
    note: "",
    ...extra,
  };
}

async function open(
  extra: Partial<DebtFields> = {},
  direction: DebtDirection = "lend",
): Promise<DebtRef> {
  const id = await createDebt(owner.userId, { ...fields(extra), direction });
  return { userId: owner.userId, id };
}

function pay(ref: DebtRef, amount: number, paidAmount = 0, walletId: string | null = owner.walletId) {
  return payDebt(ref, { paidAmount, amount, date: "2026-11-01", walletId });
}

const rowsOf = (ref: DebtRef) =>
  Transaction.find({ debtId: ref.id }).sort({ occurredAt: 1, _id: 1 }).lean();
const stored = async (ref: DebtRef) => (await Debt.findById(ref.id).lean())!;
const balances = async () => [await balanceOf(owner.walletId), await balanceOf(bankId)];

describe("debt records", () => {
  it("lending from a wallet takes the money out", async () => {
    const ref = await open({ amount: 2_000_000, person: "  Lan   Anh " });
    expect(await balances()).toEqual([8_000_000, 5_000_000]);
    const rows = await rowsOf(ref);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: "debt",
      amount: 2_000_000,
      toWalletId: null,
      walletId: null,
      categoryId: null,
      debtPaymentId: null,
      note: "Cho Lan Anh vay",
      occurredAt: new Date("2026-10-01T08:00:00+07:00"),
    });
    expect(String(rows[0].userId)).toBe(owner.userId);
    expect(String(rows[0].fromWalletId)).toBe(owner.walletId);
    expect(await stored(ref)).toMatchObject({
      direction: "lend",
      person: "Lan Anh",
      paidAmount: 0,
      status: "active",
    });
  });

  it("borrowing into a wallet adds the money", async () => {
    const ref = await open({ amount: 3_000_000 }, "borrow");
    expect(await balances()).toEqual([13_000_000, 5_000_000]);
    const [row] = await rowsOf(ref);
    expect(row.fromWalletId).toBeNull();
    expect(String(row.toWalletId)).toBe(owner.walletId);
  });

  it("without a wallet nothing is booked", async () => {
    const ref = await open({ walletId: null });
    expect(await pay(ref, 1_000_000, 0, null)).toBe("ok");
    expect(await rowsOf(ref)).toHaveLength(0);
    expect(await balances()).toEqual([10_000_000, 5_000_000]);
    expect((await stored(ref)).paidAmount).toBe(1_000_000);
  });

  it("paying in parts and settling brings the wallet back", async () => {
    const ref = await open();
    expect(await pay(ref, 2_000_000)).toBe("ok");
    expect((await stored(ref)).status).toBe("active");
    expect(await pay(ref, 3_000_000, 2_000_000)).toBe("ok");
    expect(await balances()).toEqual([10_000_000, 5_000_000]);
    expect(await stored(ref)).toMatchObject({ paidAmount: 5_000_000, status: "settled" });
    expect(await rowsOf(ref)).toHaveLength(3);
  });

  it("a payment can go to another wallet", async () => {
    const ref = await open({ amount: 2_000_000 });
    await pay(ref, 2_000_000, 0, bankId);
    expect(await balances()).toEqual([8_000_000, 7_000_000]);
  });

  it("two settlements at once book one", async () => {
    const ref = await open();
    const results = await Promise.all([pay(ref, 5_000_000), pay(ref, 5_000_000)]);
    expect(results.sort()).toEqual(["changed", "ok"]);
    expect(await rowsOf(ref)).toHaveLength(2);
    expect((await stored(ref)).payments).toHaveLength(1);
    expect(await balances()).toEqual([10_000_000, 5_000_000]);
  });

  it("paying more than what is left is refused", async () => {
    const ref = await open();
    expect(await pay(ref, 5_000_001)).toBe("changed");
    expect(await rowsOf(ref)).toHaveLength(1);
    expect(await stored(ref)).toMatchObject({ paidAmount: 0, payments: [] });
    expect(await balances()).toEqual([5_000_000, 5_000_000]);
  });

  it("removing a payment reopens the debt", async () => {
    const ref = await open({ amount: 2_000_000 });
    await pay(ref, 2_000_000);
    const paymentId = String((await stored(ref)).payments[0]._id);
    expect(await removePayment(ref, paymentId)).toBe("ok");
    expect(await stored(ref)).toMatchObject({ status: "active", paidAmount: 0, payments: [] });
    expect(await rowsOf(ref)).toHaveLength(1);
    expect(await balances()).toEqual([8_000_000, 5_000_000]);
    expect(await removePayment(ref, paymentId)).toBe("changed");
    expect(await balances()).toEqual([8_000_000, 5_000_000]);
  });

  it("editing amount and wallet moves the opening money", async () => {
    const ref = await open();
    await pay(ref, 1_000_000);
    expect(
      await updateDebt(ref, 1_000_000, fields({ amount: 4_000_000, walletId: bankId })),
    ).toBe("ok");
    expect(await balances()).toEqual([11_000_000, 1_000_000]);
    const rows = await rowsOf(ref);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      amount: 4_000_000,
      debtPaymentId: null,
      occurredAt: new Date("2026-10-01T08:00:00+07:00"),
    });
    expect(String(rows[0].fromWalletId)).toBe(bankId);
    expect(await stored(ref)).toMatchObject({ amount: 4_000_000, paidAmount: 1_000_000 });
    expect((await stored(ref)).payments).toHaveLength(1);
  });

  it("editing the amount down to what was paid settles it", async () => {
    const ref = await open();
    await pay(ref, 2_000_000);
    expect(await updateDebt(ref, 2_000_000, fields({ amount: 1_999_999 }))).toBe("changed");
    expect(await balances()).toEqual([7_000_000, 5_000_000]);
    expect(await updateDebt(ref, 2_000_000, fields({ amount: 2_000_000 }))).toBe("ok");
    expect((await stored(ref)).status).toBe("settled");
    expect(await balances()).toEqual([10_000_000, 5_000_000]);
    expect(await updateDebt(ref, 2_000_000, fields({ amount: 3_000_000 }))).toBe("ok");
    expect((await stored(ref)).status).toBe("active");
    expect(await balances()).toEqual([9_000_000, 5_000_000]);
  });

  it("renaming rewrites the notes only", async () => {
    const ref = await open();
    await pay(ref, 1_000_000);
    const before = await rowsOf(ref);
    expect(
      await updateDebt(ref, 1_000_000, fields({ person: " chị  Hà ", note: "Mua xe máy" })),
    ).toBe("ok");
    const after = await rowsOf(ref);
    expect(after.map((row) => row.note)).toEqual([
      "Cho chị Hà vay · Mua xe máy",
      "chị Hà trả nợ · Mua xe máy",
    ]);
    expect(after.map((row) => [String(row._id), row.occurredAt])).toEqual(
      before.map((row) => [String(row._id), row.occurredAt]),
    );
    expect(await balances()).toEqual([6_000_000, 5_000_000]);
    expect((await stored(ref)).person).toBe("chị Hà");
  });

  it("deleting a debt gives everything back", async () => {
    const ref = await open();
    await pay(ref, 1_000_000, 0, bankId);
    await pay(ref, 2_000_000, 1_000_000);
    expect(await removeDebt(ref)).toBe("ok");
    expect(await rowsOf(ref)).toHaveLength(0);
    expect(await Debt.findById(ref.id)).toBeNull();
    expect(await balances()).toEqual([10_000_000, 5_000_000]);
    expect(await removeDebt(ref)).toBe("changed");
  });

  it("another user cannot touch it", async () => {
    const ref = await open();
    await pay(ref, 1_000_000);
    const paymentId = String((await stored(ref)).payments[0]._id);
    const before = { debt: await stored(ref), rows: await rowsOf(ref) };
    const foreign = { id: ref.id, userId: String(new mongoose.Types.ObjectId()) };
    expect(await pay(foreign, 1_000_000, 1_000_000)).toBe("changed");
    expect(await removePayment(foreign, paymentId)).toBe("changed");
    expect(await updateDebt(foreign, 1_000_000, fields({ person: "Minh" }))).toBe("changed");
    expect(await removeDebt(foreign)).toBe("changed");
    expect({ debt: await stored(ref), rows: await rowsOf(ref) }).toEqual(before);
    expect(await balances()).toEqual([6_000_000, 5_000_000]);
  });

  it("a stale paid amount stops an edit", async () => {
    const ref = await open();
    await pay(ref, 1_000_000);
    const before = { debt: await stored(ref), rows: await rowsOf(ref) };
    expect(await updateDebt(ref, 0, fields({ amount: 4_000_000, walletId: bankId }))).toBe(
      "changed",
    );
    expect({ debt: await stored(ref), rows: await rowsOf(ref) }).toEqual(before);
    expect(await balances()).toEqual([6_000_000, 5_000_000]);
  });

  it("editing the date moves the opening transaction", async () => {
    const ref = await open();
    expect(await updateDebt(ref, 0, fields({ date: "2026-09-15" }))).toBe("ok");
    const rows = await rowsOf(ref);
    expect(rows).toHaveLength(1);
    expect(rows[0].occurredAt).toEqual(new Date("2026-09-15T08:00:00+07:00"));
    expect(await balances()).toEqual([5_000_000, 5_000_000]);
  });

  it("editing can add a wallet and take it away again", async () => {
    const ref = await open({ walletId: null });
    expect(await updateDebt(ref, 0, fields({ walletId: bankId }))).toBe("ok");
    expect(await rowsOf(ref)).toHaveLength(1);
    expect(await balances()).toEqual([10_000_000, 0]);
    expect(await updateDebt(ref, 0, fields({ walletId: null }))).toBe("ok");
    expect(await rowsOf(ref)).toHaveLength(0);
    expect(await balances()).toEqual([10_000_000, 5_000_000]);
  });

  it("paying a borrowed debt takes money out, removing gives it back", async () => {
    const ref = await open({ amount: 3_000_000 }, "borrow");
    expect(await pay(ref, 1_000_000, 0, bankId)).toBe("ok");
    expect(await balances()).toEqual([13_000_000, 4_000_000]);
    const paymentId = String((await stored(ref)).payments[0]._id);
    expect(await removePayment(ref, paymentId)).toBe("ok");
    expect(await balances()).toEqual([13_000_000, 5_000_000]);
    expect(await rowsOf(ref)).toHaveLength(1);
  });

  it("the 101st payment is refused", async () => {
    const ref = await open();
    await Debt.updateOne(
      { _id: ref.id },
      {
        paidAmount: 100,
        payments: Array.from({ length: 100 }, () => ({
          amount: 1,
          date: "2026-11-01",
          walletId: null,
        })),
      },
    );
    expect(await pay(ref, 1_000, 100)).toBe("changed");
    expect((await stored(ref)).payments).toHaveLength(100);
    expect(await rowsOf(ref)).toHaveLength(1);
    expect(await balances()).toEqual([5_000_000, 5_000_000]);
  });
});
