import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCategoryAction } from "@/actions/categories";
import {
  confirmInstallmentAction,
  createInstallmentAction,
  deleteInstallmentAction,
  ensureInstallmentCategoryAction,
  listInstallmentsAction,
  reopenInstallmentAction,
  settleInstallmentAction,
  updateInstallmentAction,
} from "@/actions/installments";
import { archiveWalletAction } from "@/actions/wallets";
import { deleteTransactions, restoreTransactions } from "@/lib/deleted-transactions";
import type { InstallmentDoc } from "@/lib/installment-records";
import { Category } from "@/models/category";
import { Installment } from "@/models/installment";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import { balanceOf, createInstallment, seed, startDb, stopDb } from "./setup";

const signedIn = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: signedIn.userId } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const today = "2026-12-28";
let owner: Awaited<ReturnType<typeof seed>>;

const failure = (error: string) => ({ success: false, error });
const missing = failure("Không tìm thấy khoản trả góp");
const alreadyDone = failure("Kỳ này đã được xử lý");
const futureDate = failure("Ngày ghi không được sau hôm nay");

const recorded = () => Transaction.find({ userId: owner.userId }).lean();
const count = () => Installment.countDocuments({ userId: owner.userId });
const reload = async (id: unknown) =>
  (await Installment.findById(id).lean()) as unknown as InstallmentDoc;

const input = (extra: Record<string, unknown> = {}) => ({
  name: "iPhone 17",
  totalAmount: 12_000_000,
  months: 12,
  monthlyFee: 0,
  startDate: "2026-09-15",
  paidCount: 3,
  walletId: owner.walletId,
  categoryId: owner.expenseId,
  ...extra,
});

const updateInput = (doc: InstallmentDoc, extra: Record<string, unknown> = {}) => ({
  id: String(doc._id),
  name: doc.name,
  totalAmount: doc.totalAmount,
  months: doc.months,
  monthlyFee: doc.monthlyFee,
  startDate: doc.startDate,
  paidCount: doc.paidCount,
  previousPaidCount: doc.paidCount,
  walletId: String(doc.walletId),
  categoryId: String(doc.categoryId),
  ...extra,
});

const settleInput = (doc: InstallmentDoc, extra: Record<string, unknown> = {}) => ({
  id: String(doc._id),
  paidCount: doc.paidCount,
  amount: 9_000_000,
  date: today,
  ...extra,
});

/** Reads the plan again, as a freshly opened form does, and saves the changes. */
const edit = async (id: unknown, extra: Record<string, unknown>) =>
  updateInstallmentAction(updateInput(await reload(id), extra));

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
  signedIn.userId = owner.userId;
  // 10:00 in Vietnam
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-28T03:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createInstallmentAction", () => {
  it("creates a partly paid plan without recording anything", async () => {
    expect(await createInstallmentAction(input())).toEqual({ success: true });
    expect(await recorded()).toHaveLength(0);
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);

    const result = await listInstallmentsAction();
    expect(result.data).toMatchObject({
      today,
      remainingTotal: 9_000_000,
      nextTotal: 1_000_000,
    });
    expect(result.data?.items).toHaveLength(1);
    expect(result.data?.items[0]).toMatchObject({
      paidCount: 3,
      nextDate: "2026-12-15",
      nextAmount: 1_000_000,
      endDate: "2027-08-15",
      remainingPrincipal: 9_000_000,
      remainingTotal: 9_000_000,
      pendingCount: 1,
      locked: false,
      status: "active",
      settledDate: null,
      walletId: owner.walletId,
      walletName: "Tiền mặt",
      categoryName: "Nhà ở",
    });
  });

  it("rejects invalid data", async () => {
    const invalid = [
      { months: 1, paidCount: 0 },
      { months: 121 },
      { paidCount: 12 },
      { totalAmount: 5, paidCount: 0 },
      { monthlyFee: -1 },
      { categoryId: owner.incomeId },
    ];
    for (const extra of invalid) {
      expect((await createInstallmentAction(input(extra))).success).toBe(false);
    }
    expect(await count()).toBe(0);
  });

  it("stops at 100 plans", async () => {
    const doc = await createInstallment(owner);
    await Installment.insertMany(
      Array.from({ length: 99 }, () => ({ ...doc, _id: new Installment()._id })),
    );
    expect(await createInstallmentAction(input())).toEqual(
      failure("Tối đa 100 khoản trả góp"),
    );
    expect(await count()).toBe(100);
  });
});

describe("confirmInstallmentAction", () => {
  let doc: InstallmentDoc;
  beforeEach(async () => {
    doc = await createInstallment(owner);
  });
  const confirm = (period: number, extra: Record<string, unknown> = {}) =>
    confirmInstallmentAction({ id: String(doc._id), period, ...extra });

  it("records a period once when confirmed twice", async () => {
    expect(await confirm(4)).toEqual({ success: true });
    expect(await confirm(4)).toEqual(alreadyDone);
    const rows = await recorded();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ amount: 1_000_000, installmentPeriod: 4 });
    expect(rows[0].occurredAt.toISOString()).toBe("2026-12-15T01:00:00.000Z");
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  });

  it("uses the edited amount and date", async () => {
    await confirm(4, { amount: 1_100_000, date: "2026-12-20" });
    const [row] = await recorded();
    expect(row.amount).toBe(1_100_000);
    expect(row.occurredAt.toISOString()).toBe("2026-12-20T01:00:00.000Z");
  });

  it("takes the fee and the rounding remainder in the last period", async () => {
    const last = await createInstallment(owner, {
      totalAmount: 10_000_000,
      months: 3,
      monthlyFee: 50_000,
      startDate: "2026-10-15",
      paidCount: 2,
    });
    expect(await confirmInstallmentAction({ id: String(last._id), period: 3 })).toEqual({
      success: true,
    });
    const [row] = await recorded();
    expect(row.amount).toBe(3_383_334);
    expect(await balanceOf(owner.walletId)).toBe(10_000_000 - 3_383_334);
    expect(await reload(last._id)).toMatchObject({ paidCount: 3, status: "completed" });
  });

  it("rejects a period that is not due", async () => {
    await Installment.updateOne({ _id: doc._id }, { paidCount: 4 });
    expect(await confirm(5)).toEqual(failure("Kỳ này chưa đến hạn"));
    expect(await recorded()).toHaveLength(0);
  });

  it("never records a period past the last one", async () => {
    await Installment.updateOne({ _id: doc._id }, { months: 3 });
    expect((await confirm(4)).success).toBe(false);
    expect(await recorded()).toHaveLength(0);
  });

  it("rejects a recording date after today", async () => {
    expect(await confirm(4, { date: "2026-12-29" })).toEqual(futureDate);
    expect(
      await settleInstallmentAction(settleInput(doc, { date: "2026-12-29" })),
    ).toEqual(futureDate);
    expect(await recorded()).toHaveLength(0);
  });

  it("explains when the wallet or category is gone", async () => {
    await Category.deleteOne({ _id: owner.expenseId });
    const category = failure("Danh mục không còn dùng được, hãy sửa khoản trả góp");
    expect(await confirm(4)).toEqual(category);
    await Wallet.updateOne({ _id: owner.walletId }, { isArchived: true });
    const wallet = failure("Ví không còn dùng được, hãy sửa khoản trả góp");
    expect(await confirm(4)).toEqual(wallet);
    expect(await settleInstallmentAction(settleInput(doc))).toEqual(wallet);
    expect(await recorded()).toHaveLength(0);
    expect((await reload(doc._id)).paidCount).toBe(3);
  });
});

describe("settle and reopen", () => {
  it("reopens only after the settlement transaction is deleted", async () => {
    const doc = await createInstallment(owner);
    const id = String(doc._id);
    expect(await settleInstallmentAction(settleInput(doc))).toEqual({ success: true });
    expect(await settleInstallmentAction(settleInput(doc))).toEqual(alreadyDone);
    expect(await reload(id)).toMatchObject({
      status: "completed",
      settledDate: today,
      paidCount: 3,
    });
    expect(await balanceOf(owner.walletId)).toBe(1_000_000);
    expect(await reopenInstallmentAction({ id })).toEqual(
      failure("Hãy xoá giao dịch tất toán trước"),
    );

    const [row] = await recorded();
    await deleteTransactions(owner.userId, [String(row._id)]);
    expect(await reopenInstallmentAction({ id })).toEqual({ success: true });
    expect(await reload(id)).toMatchObject({ status: "active", settledDate: null });
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);
  });
});

describe("a period that already has a transaction", () => {
  let doc: InstallmentDoc;
  let id: string;
  beforeEach(async () => {
    doc = await createInstallment(owner);
    id = String(doc._id);
  });
  const confirm = () => confirmInstallmentAction({ id, period: 4 });
  const remove = async () => {
    const [row] = await recorded();
    return deleteTransactions(owner.userId, [String(row._id)]);
  };

  it("says how to fix paidCount after a delete was undone", async () => {
    await confirm();
    const { batchId } = await remove();
    await edit(id, { paidCount: 3 });
    await restoreTransactions(owner.userId, batchId);

    const hint = failure(
      "Kỳ 4 đã có giao dịch. Hãy sửa số kỳ đã trả của khoản này thành 4.",
    );
    expect(await confirm()).toEqual(hint);
    expect(await settleInstallmentAction(settleInput(doc))).toEqual(hint);
    expect((await reload(id)).paidCount).toBe(3);
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  });

  it("asks to delete a payoff that came back after reopening", async () => {
    await settleInstallmentAction(settleInput(doc));
    const { batchId } = await remove();
    await reopenInstallmentAction({ id });
    await restoreTransactions(owner.userId, batchId);

    const hint = failure("Khoản này còn giao dịch tất toán. Hãy xoá giao dịch đó trước.");
    expect(await confirm()).toEqual(hint);
    expect(await settleInstallmentAction(settleInput(doc))).toEqual(hint);
    expect(await reload(id)).toMatchObject({ status: "active", paidCount: 3 });
    expect(await balanceOf(owner.walletId)).toBe(1_000_000);
  });

  it("keeps the link to the period through delete and restore", async () => {
    await confirm();
    const { batchId } = await remove();
    expect(await balanceOf(owner.walletId)).toBe(10_000_000);
    expect(await restoreTransactions(owner.userId, batchId)).toEqual({ restored: 1 });
    const [row] = await recorded();
    expect(String(row.installmentId)).toBe(id);
    expect(row.installmentPeriod).toBe(4);
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  });

  it("does not restore a period that was recorded again", async () => {
    await confirm();
    const { batchId } = await remove();
    await edit(id, { paidCount: 3 });
    expect(await confirm()).toEqual({ success: true });
    expect(await restoreTransactions(owner.userId, batchId)).toEqual({ error: "duplicate" });
    expect(await recorded()).toHaveLength(1);
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  });
});

describe("updateInstallmentAction", () => {
  let doc: InstallmentDoc;
  beforeEach(async () => {
    doc = await createInstallment(owner);
  });
  const confirm = () => confirmInstallmentAction({ id: String(doc._id), period: 4 });

  it("changes everything while nothing is recorded", async () => {
    expect(
      await edit(doc._id, { totalAmount: 6_000_000, months: 6, startDate: "2026-10-15" }),
    ).toEqual({ success: true });
    expect(await reload(doc._id)).toMatchObject({
      totalAmount: 6_000_000,
      months: 6,
      startDate: "2026-10-15",
    });
  });

  it("locks amount, months and start date once recorded", async () => {
    await confirm();
    const locked = failure(
      "Khoản đã có giao dịch nên không đổi được số tiền, số tháng và ngày bắt đầu",
    );
    expect(await edit(doc._id, { months: 24 })).toEqual(locked);
    expect(await edit(doc._id, { totalAmount: 6_000_000 })).toEqual(locked);
    expect(await edit(doc._id, { startDate: "2026-09-16" })).toEqual(locked);
    expect(await edit(doc._id, { name: "Máy mới", monthlyFee: 10_000 })).toEqual({
      success: true,
    });
    expect(await reload(doc._id)).toMatchObject({
      name: "Máy mới",
      monthlyFee: 10_000,
      months: 12,
    });
    expect((await listInstallmentsAction()).data?.items[0].locked).toBe(true);
  });

  it("rejects a form opened before the plan moved on", async () => {
    expect(await edit(doc._id, { previousPaidCount: 2 })).toEqual(
      failure("Khoản này vừa thay đổi, hãy mở lại để sửa"),
    );
  });

  it("does not lower paidCount below a recorded period", async () => {
    await confirm();
    expect(await edit(doc._id, { paidCount: 3 })).toEqual(
      failure("Hãy xoá giao dịch của kỳ 4 trước"),
    );
    const [row] = await recorded();
    await deleteTransactions(owner.userId, [String(row._id)]);
    expect(await edit(doc._id, { paidCount: 3 })).toEqual({ success: true });
    expect(await confirm()).toEqual({ success: true });
  });

  it("completes and reactivates with paidCount", async () => {
    expect(await edit(doc._id, { paidCount: 12 })).toEqual({ success: true });
    expect((await reload(doc._id)).status).toBe("completed");
    expect(await edit(doc._id, { paidCount: 11 })).toEqual({ success: true });
    expect((await reload(doc._id)).status).toBe("active");
  });

  it("only lets a settled plan change its other fields", async () => {
    await settleInstallmentAction(settleInput(doc));
    const settled = failure("Khoản đã tất toán, hãy mở lại trước khi sửa số tiền hoặc số kỳ");
    for (const extra of [
      { paidCount: 4 },
      { totalAmount: 6_000_000 },
      { months: 24 },
      { startDate: "2026-09-16" },
    ]) {
      expect(await edit(doc._id, extra)).toEqual(settled);
    }
    expect(await edit(doc._id, { name: "Máy cũ", monthlyFee: 5_000 })).toEqual({
      success: true,
    });
    expect(await reload(doc._id)).toMatchObject({
      name: "Máy cũ",
      monthlyFee: 5_000,
      status: "completed",
      settledDate: today,
    });
  });

  it("rejects a wallet that cannot be used", async () => {
    const other = await seed();
    expect(await edit(doc._id, { walletId: other.walletId })).toEqual(
      failure("Ví không hợp lệ"),
    );
  });
});

describe("updating a plan whose wallet or category is gone", () => {
  const done = { paidCount: 12, status: "completed" };
  const badWallet = failure("Ví không hợp lệ");

  it("still renames a completed plan", async () => {
    const doc = await createInstallment(owner, done);
    await archiveWalletAction(owner.walletId);
    await deleteCategoryAction(owner.expenseId);
    expect(await edit(doc._id, { name: "Máy cũ" })).toEqual({ success: true });
    expect((await reload(doc._id)).name).toBe("Máy cũ");
  });

  it("checks a completed plan whose wallet or category changes", async () => {
    const doc = await createInstallment(owner, done);
    const other = await seed();
    await archiveWalletAction(owner.walletId);
    expect(await edit(doc._id, { categoryId: other.expenseId })).toEqual(badWallet);
    expect(await edit(doc._id, { walletId: other.walletId })).toEqual(badWallet);
  });

  it("checks a plan that becomes or stays active", async () => {
    const doc = await createInstallment(owner, done);
    await archiveWalletAction(owner.walletId);
    expect(await edit(doc._id, { paidCount: 11 })).toEqual(badWallet);

    const running = await createInstallment(owner);
    expect(await edit(running._id, { name: "Máy cũ" })).toEqual(badWallet);
  });
});

describe("deleteInstallmentAction", () => {
  it("keeps recorded transactions and the balance", async () => {
    const doc = await createInstallment(owner);
    const id = String(doc._id);
    await confirmInstallmentAction({ id, period: 4 });
    expect(await deleteInstallmentAction({ id })).toEqual({ success: true });
    expect(await count()).toBe(0);
    expect(await recorded()).toHaveLength(1);
    expect(await balanceOf(owner.walletId)).toBe(9_000_000);
  });
});

describe("wallets and categories in use", () => {
  it("blocks a wallet or category only while the plan is active", async () => {
    const child = await Category.create({
      userId: owner.userId,
      name: "Điện thoại",
      kind: "expense",
      parentId: owner.expenseId,
    });
    const doc = await createInstallment(owner, { categoryId: child._id });
    expect(await archiveWalletAction(owner.walletId)).toEqual(
      failure("Ví đang dùng cho 1 khoản trả góp. Hãy đổi ví hoặc xóa các khoản đó trước."),
    );
    expect(await deleteCategoryAction(owner.expenseId)).toEqual(
      failure(
        "Danh mục đang dùng cho 1 khoản trả góp. Hãy đổi danh mục hoặc xóa các khoản đó trước.",
      ),
    );

    await Installment.updateOne({ _id: doc._id }, { status: "completed" });
    expect(await archiveWalletAction(owner.walletId)).toEqual({ success: true });
    expect(await deleteCategoryAction(owner.expenseId)).toEqual({ success: true });
  });
});

describe("listInstallmentsAction", () => {
  it("puts active plans by next date first, then completed ones with zeros", async () => {
    await createInstallment(owner, { name: "Xong", paidCount: 12, status: "completed" });
    await createInstallment(owner, { name: "Sau", paidCount: 4 });
    await createInstallment(owner, { name: "Trước" });

    const result = await listInstallmentsAction();
    expect(result.data?.items.map((item) => item.name)).toEqual(["Trước", "Sau", "Xong"]);
    expect(result.data?.items[2]).toMatchObject({
      nextDate: null,
      nextAmount: 0,
      remainingPrincipal: 0,
      remainingTotal: 0,
      pendingCount: 0,
    });
    expect(result.data).toMatchObject({ remainingTotal: 17_000_000, nextTotal: 2_000_000 });
  });
});

it("never touches plans of someone else", async () => {
  const doc = await createInstallment(await seed());
  const id = String(doc._id);
  const mine = { walletId: owner.walletId, categoryId: owner.expenseId };
  expect(await updateInstallmentAction(updateInput(doc, mine))).toEqual(missing);
  expect(await confirmInstallmentAction({ id, period: 4 })).toEqual(missing);
  expect(await settleInstallmentAction(settleInput(doc))).toEqual(missing);
  expect(await reopenInstallmentAction({ id })).toEqual(missing);
  expect(await deleteInstallmentAction({ id })).toEqual(missing);
  expect((await listInstallmentsAction()).data?.items).toEqual([]);
  expect(await reload(id)).toEqual(doc);
});

it("rejects malformed ids", async () => {
  const id = "abc";
  expect(await confirmInstallmentAction({ id, period: 1 })).toEqual(missing);
  expect(await reopenInstallmentAction({ id })).toEqual(missing);
  expect(await deleteInstallmentAction({ id })).toEqual(missing);
});

it("creates the default category once", async () => {
  await ensureInstallmentCategoryAction();
  await ensureInstallmentCategoryAction();
  const rows = await Category.find({ userId: owner.userId, name: "Trả góp" }).lean();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ kind: "expense", icon: "MdCreditCard" });
});
