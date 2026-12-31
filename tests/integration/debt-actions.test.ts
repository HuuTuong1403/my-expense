import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDebtAction,
  deleteDebtAction,
  listDebtsAction,
  payDebtAction,
  removeDebtPaymentAction,
  updateDebtAction,
} from "@/actions/debts";
import { Debt } from "@/models/debt";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import { balanceOf, seed, startDb, stopDb } from "./setup";

const signedIn = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: signedIn.userId } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const today = "2026-12-28";
const tomorrow = "2026-12-29";
let owner: Awaited<ReturnType<typeof seed>>;

const failure = (error: string) => ({ success: false, error });
const changed = failure("Khoản này vừa thay đổi, hãy kiểm tra lại");
const missing = failure("Không tìm thấy khoản nợ");
const badWallet = failure("Ví không hợp lệ");
const futureDebt = failure("Ngày vay không được sau hôm nay");
const badPayDate = failure("Ngày trả phải từ ngày vay đến hôm nay");

const input = (extra: Record<string, unknown> = {}) => ({
  direction: "lend",
  person: "Lan",
  amount: 5_000_000,
  date: "2026-10-01",
  dueDate: null,
  walletId: owner.walletId,
  note: "",
  ...extra,
});

async function open(extra: Record<string, unknown> = {}): Promise<string> {
  expect(await createDebtAction(input(extra))).toEqual({ success: true });
  const doc = await Debt.findOne({ userId: owner.userId }).sort({ _id: -1 }).lean();
  return String(doc!._id);
}

const payInput = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  paidAmount: 0,
  amount: 1_000_000,
  date: today,
  walletId: owner.walletId,
  ...extra,
});

const updateInput = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  paidAmount: 0,
  person: "Lan",
  amount: 5_000_000,
  date: "2026-10-01",
  dueDate: null,
  walletId: owner.walletId,
  note: "",
  ...extra,
});

const stored = async (id: string) => (await Debt.findById(id).lean())!;
const snapshot = async () => ({
  debts: await Debt.find().sort({ _id: 1 }).lean(),
  rows: await Transaction.find().sort({ _id: 1 }).lean(),
  wallets: await Wallet.find().sort({ _id: 1 }).lean(),
});

async function list() {
  const result = await listDebtsAction();
  if (!result.success) throw new Error("list failed");
  return result.data;
}

/** A savings wallet, an archived one and one of somebody else. */
async function unusableWallets(): Promise<string[]> {
  const wallets = await Wallet.create([
    { userId: owner.userId, name: "Sổ", type: "savings" },
    { userId: owner.userId, name: "Cũ", type: "cash", isArchived: true },
    { userId: new mongoose.Types.ObjectId(), name: "Lạ", type: "cash" },
  ]);
  return wallets.map((wallet) => String(wallet._id));
}

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await Promise.all([Debt.deleteMany(), Transaction.deleteMany(), Wallet.deleteMany()]);
  owner = await seed();
  signedIn.userId = owner.userId;
  // 10:00 in Vietnam
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-28T03:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createDebtAction", () => {
  it("saves the debt and moves the wallet", async () => {
    const id = await open({ person: "  Lan  " });
    expect(await stored(id)).toMatchObject({ person: "Lan", amount: 5_000_000, status: "active" });
    expect(await balanceOf(owner.walletId)).toBe(5_000_000);
  });

  it("refuses a day after today and unusable wallets", async () => {
    const wallets = await unusableWallets();
    const before = await snapshot();
    expect(await createDebtAction(input({ date: tomorrow }))).toEqual(futureDebt);
    for (const walletId of wallets) {
      expect(await createDebtAction(input({ walletId }))).toEqual(badWallet);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("stops at 500 debts", async () => {
    await Debt.insertMany(
      Array.from({ length: 499 }, () => input({ userId: owner.userId, walletId: null })),
    );
    await open({ walletId: null });
    expect(await createDebtAction(input())).toEqual(failure("Tối đa 500 khoản nợ"));
    expect(await Debt.countDocuments({ userId: owner.userId })).toBe(500);
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);
  });
});

describe("payDebtAction", () => {
  it("pays in parts until settled", async () => {
    const id = await open();
    expect(await payDebtAction(payInput(id))).toEqual({ success: true });
    expect(
      await payDebtAction(payInput(id, { paidAmount: 1_000_000, amount: 4_000_000 })),
    ).toEqual({ success: true });
    expect((await stored(id)).status).toBe("settled");
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);
  });

  it("refuses too much, a day out of range and unusable wallets", async () => {
    const wallets = await unusableWallets();
    const id = await open();
    const before = await snapshot();
    expect(await payDebtAction(payInput(id, { amount: 5_000_001 }))).toEqual(
      failure("Số tiền trả không được quá số còn nợ"),
    );
    expect(await payDebtAction(payInput(id, { date: "2026-09-30" }))).toEqual(badPayDate);
    expect(await payDebtAction(payInput(id, { date: tomorrow }))).toEqual(badPayDate);
    for (const walletId of wallets) {
      expect(await payDebtAction(payInput(id, { walletId }))).toEqual(badWallet);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("reports a second tap on settling as a change, not as a wrong amount", async () => {
    const id = await open();
    const all = payInput(id, { amount: 5_000_000 });
    const results = await Promise.all([payDebtAction(all), payDebtAction(all)]);
    expect(results).toContainEqual({ success: true });
    expect(results).toContainEqual(changed);
    expect(await payDebtAction(all)).toEqual(changed);
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);
  });

  it("stops at 100 payments", async () => {
    const id = await open();
    await Debt.updateOne(
      { _id: id },
      {
        paidAmount: 100,
        payments: Array.from({ length: 100 }, () => ({ amount: 1, date: today, walletId: null })),
      },
    );
    expect(await payDebtAction(payInput(id, { paidAmount: 100 }))).toEqual(
      failure("Tối đa 100 lần trả cho mỗi khoản"),
    );
    expect((await stored(id)).payments).toHaveLength(100);
  });
});

describe("updateDebtAction", () => {
  it("saves the changes", async () => {
    const id = await open();
    const edit = updateInput(id, { amount: 2_000_000, dueDate: tomorrow, note: "Xe" });
    expect(await updateDebtAction(edit)).toEqual({ success: true });
    expect(await stored(id)).toMatchObject({ amount: 2_000_000, dueDate: tomorrow, note: "Xe" });
    expect(await balanceOf(owner.walletId)).toBe(8_000_000);
  });

  it("refuses values that do not fit the payments, and unusable wallets", async () => {
    const wallets = await unusableWallets();
    const id = await open();
    await payDebtAction(payInput(id, { date: "2026-12-01", amount: 2_000_000 }));
    await payDebtAction(payInput(id, { paidAmount: 2_000_000, date: "2026-11-01" }));
    const paid = { paidAmount: 3_000_000 };
    const before = await snapshot();
    expect(await updateDebtAction(updateInput(id, { ...paid, date: tomorrow }))).toEqual(
      futureDebt,
    );
    expect(await updateDebtAction(updateInput(id, { ...paid, amount: 2_999_999 }))).toEqual(
      failure("Số tiền không được nhỏ hơn số đã trả"),
    );
    expect(await updateDebtAction(updateInput(id, { ...paid, date: "2026-11-02" }))).toEqual(
      failure("Ngày vay không được sau lần trả đầu tiên"),
    );
    for (const walletId of wallets) {
      expect(await updateDebtAction(updateInput(id, { ...paid, walletId }))).toEqual(badWallet);
    }
    // Stale: the amount is also too small, but the change is what gets reported.
    expect(await updateDebtAction(updateInput(id, { amount: 1 }))).toEqual(changed);
    expect(await snapshot()).toEqual(before);
    expect(await updateDebtAction(updateInput(id, { ...paid, date: "2026-11-01" }))).toEqual({
      success: true,
    });
  });
});

describe("removing", () => {
  it("removes a payment once", async () => {
    const id = await open();
    await payDebtAction(payInput(id));
    const paymentId = String((await stored(id)).payments[0]._id);
    expect(await removeDebtPaymentAction({ id, paymentId })).toEqual({ success: true });
    expect(await removeDebtPaymentAction({ id, paymentId })).toEqual(changed);
    expect(await balanceOf(owner.walletId)).toBe(5_000_000);
  });

  it("deletes a debt once", async () => {
    const id = await open();
    expect(await deleteDebtAction({ id })).toEqual({ success: true });
    expect(await deleteDebtAction({ id })).toEqual(missing);
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);
  });

  it("answers a malformed id without throwing", async () => {
    const id = await open();
    expect(await updateDebtAction(updateInput("x"))).toEqual(missing);
    expect(await payDebtAction(payInput("x"))).toEqual(missing);
    expect(await removeDebtPaymentAction({ id: "x", paymentId: id })).toEqual(missing);
    expect(await removeDebtPaymentAction({ id, paymentId: "x" })).toEqual(
      failure("Dữ liệu không hợp lệ"),
    );
    expect(await deleteDebtAction({ id: "x" })).toEqual(missing);
  });
});

describe("another user", () => {
  it("sees and changes nothing", async () => {
    const id = await open();
    await payDebtAction(payInput(id));
    const paymentId = String((await stored(id)).payments[0]._id);
    const other = await seed();
    signedIn.userId = other.userId;
    const before = await snapshot();
    const paid = { paidAmount: 1_000_000 };
    expect(await payDebtAction(payInput(id, { ...paid, walletId: null }))).toEqual(missing);
    expect(await updateDebtAction(updateInput(id, paid))).toEqual(missing);
    expect(await removeDebtPaymentAction({ id, paymentId })).toEqual(missing);
    expect(await deleteDebtAction({ id })).toEqual(missing);
    expect((await list()).items).toEqual([]);
    expect(await snapshot()).toEqual(before);
  });
});

describe("listDebtsAction", () => {
  it("lists own debts, newest first, with names and what is left", async () => {
    const bank = await Wallet.create({ userId: owner.userId, name: "Bank", type: "bank" });
    const older = await open();
    await payDebtAction(payInput(older, { walletId: String(bank._id) }));
    await payDebtAction(payInput(older, { paidAmount: 1_000_000, walletId: null }));
    vi.setSystemTime(new Date("2026-12-28T04:00:00Z"));
    const newer = await open({ direction: "borrow", amount: 1_000_000, walletId: null });
    await payDebtAction(payInput(newer, { walletId: null }));

    const data = await list();
    expect(data.today).toBe(today);
    expect(data.items.map((item) => item.id)).toEqual([newer, older]);
    expect(data.items[0]).toMatchObject({
      status: "settled",
      remaining: 0,
      walletId: null,
      walletUsable: false,
    });
    expect(data.items[0].walletName).toBeUndefined();
    expect(data.items[1]).toMatchObject({
      remaining: 3_000_000,
      walletName: "Tiền mặt",
      walletUsable: true,
    });
    expect(data.items[1].payments.map((item) => item.walletName)).toEqual(["Bank", undefined]);
    expect(data.items[1].payments[0]).toMatchObject({
      id: expect.any(String),
      walletId: String(bank._id),
      date: today,
    });
  });

  it("an archived first wallet: named, not usable, still editable and refunded", async () => {
    const id = await open();
    await payDebtAction(payInput(id));
    await Wallet.updateOne({ _id: owner.walletId }, { isArchived: true });

    const [item] = (await list()).items;
    expect(item).toMatchObject({ walletName: "Tiền mặt", walletUsable: false });
    expect(item.payments[0].walletName).toBe("Tiền mặt");

    const paid = { paidAmount: 1_000_000 };
    expect(await updateDebtAction(updateInput(id, { ...paid, note: "Xe" }))).toEqual({
      success: true,
    });
    const settle = { ...paid, amount: 4_000_000 };
    expect(await payDebtAction(payInput(id, settle))).toEqual(badWallet);
    expect(await payDebtAction(payInput(id, { ...settle, walletId: null }))).toEqual({
      success: true,
    });
    expect(await deleteDebtAction({ id })).toEqual({ success: true });
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);
  });
});
