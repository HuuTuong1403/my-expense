import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCategoryAction } from "@/actions/categories";
import {
  createTemplateAction,
  deleteTemplateAction,
  listTemplatesAction,
  recordTemplateAction,
  updateTemplateAction,
} from "@/actions/templates";
import { archiveWalletAction } from "@/actions/wallets";
import { Category } from "@/models/category";
import { QuickTemplate } from "@/models/quick-template";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import { balanceOf, seed, startDb, stopDb } from "./setup";

const signedIn = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: signedIn.userId } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const BROKEN = "Mẫu cần sửa: ví hoặc danh mục không còn dùng được";
const NOT_FOUND = "Không tìm thấy mẫu";
let owner: Awaited<ReturnType<typeof seed>>;

const failure = (error: string) => ({ success: false, error });
const recorded = () => Transaction.find({ userId: owner.userId }).lean();

const input = (extra: Record<string, unknown> = {}) => ({
  name: "Cà phê",
  type: "expense",
  amount: 35_000,
  walletId: owner.walletId,
  categoryId: owner.expenseId,
  onHome: false,
  ...extra,
});

async function create(extra: Record<string, unknown> = {}): Promise<string> {
  const result = await createTemplateAction(input(extra));
  if (!result.success) {
    throw new Error(result.error);
  }
  return result.data.id;
}

async function list() {
  return (await listTemplatesAction()).data;
}

const breakTemplate: [string, () => Promise<unknown>][] = [
  ["archived wallet", () => Wallet.updateOne({ _id: owner.walletId }, { isArchived: true })],
  ["deleted wallet", () => Wallet.deleteOne({ _id: owner.walletId })],
  ["deleted category", () => Category.deleteOne({ _id: owner.expenseId })],
  ["category of the other kind", () => Category.updateOne({ _id: owner.expenseId }, { kind: "income" })],
];

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
  signedIn.userId = owner.userId;
});

describe("recordTemplateAction", () => {
  it("records with the saved values", async () => {
    const id = await create();
    const before = Date.now();
    const result = await recordTemplateAction({ id });

    const [transaction, ...rest] = await recorded();
    expect(rest).toHaveLength(0);
    expect(result).toEqual({ success: true, data: { transactionId: String(transaction._id) } });
    expect(transaction).toMatchObject({ type: "expense", amount: 35_000, note: "Cà phê" });
    expect(String(transaction.walletId)).toBe(owner.walletId);
    expect(String(transaction.categoryId)).toBe(owner.expenseId);
    expect(transaction.occurredAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(transaction.occurredAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(await balanceOf(owner.walletId)).toBe(9_965_000);
  });

  it("adds money for an income template", async () => {
    const id = await create({ type: "income", categoryId: owner.incomeId, amount: 50_000 });
    await recordTemplateAction({ id });
    expect(await balanceOf(owner.walletId)).toBe(10_050_000);
  });

  it("records again on a second tap", async () => {
    const id = await create();
    await recordTemplateAction({ id });
    await recordTemplateAction({ id });
    expect(await recorded()).toHaveLength(2);
    expect(await balanceOf(owner.walletId)).toBe(9_930_000);
  });

  it.each(breakTemplate)("refuses a broken template: %s", async (_name, breakIt) => {
    const id = await create();
    await breakIt();
    const balance = await balanceOf(owner.walletId);
    expect(await recordTemplateAction({ id })).toEqual(failure(BROKEN));
    expect(await recorded()).toHaveLength(0);
    expect(await balanceOf(owner.walletId)).toBe(balance);
  });
});

describe("listTemplatesAction", () => {
  it("returns what the screens show", async () => {
    await create({ onHome: true });
    expect(await list()).toEqual([
      expect.objectContaining({
        name: "Cà phê",
        type: "expense",
        amount: 35_000,
        onHome: true,
        walletName: "Tiền mặt",
        categoryName: "Nhà ở",
        broken: false,
      }),
    ]);
  });

  it.each(breakTemplate)("lists broken templates: %s", async (_name, breakIt) => {
    await create();
    await breakIt();
    expect((await list()).map((item) => item.broken)).toEqual([true]);
  });

  it("sorts home templates first", async () => {
    await create({ name: "A" });
    await create({ name: "B", onHome: true });
    await create({ name: "C" });
    await create({ name: "D", onHome: true });
    expect((await list()).map((item) => item.name)).toEqual(["B", "D", "A", "C"]);
  });
});

describe("limits", () => {
  const HOME_FULL = "Tổng quan chỉ hiện tối đa 3 mẫu";

  it("limits home templates to 3", async () => {
    const first = await create({ onHome: true });
    await create({ onHome: true });
    await create({ onHome: true });
    const other = await create();

    expect(await createTemplateAction(input({ onHome: true }))).toEqual(failure(HOME_FULL));
    expect(await updateTemplateAction(input({ id: other, onHome: true }))).toEqual(
      failure(HOME_FULL),
    );
    expect(
      (await updateTemplateAction(input({ id: first, onHome: true, name: "Trà" }))).success,
    ).toBe(true);
  });

  it("limits to 30 templates", async () => {
    await QuickTemplate.insertMany(
      Array.from({ length: 30 }, () => ({ ...input(), userId: owner.userId })),
    );
    expect(await createTemplateAction(input())).toEqual(failure("Tối đa 30 mẫu ghi nhanh"));
  });
});

describe("ownership and references", () => {
  it("validates references", async () => {
    const stranger = await seed();
    const archived = await Wallet.create({
      userId: new mongoose.Types.ObjectId(owner.userId),
      name: "Cũ",
      type: "cash",
      isArchived: true,
    });
    const id = await create();
    const cases = [
      [{ walletId: String(archived._id) }, "Ví không hợp lệ"],
      [{ walletId: stranger.walletId }, "Ví không hợp lệ"],
      [{ categoryId: owner.incomeId }, "Danh mục không hợp lệ"],
      [{ categoryId: stranger.expenseId }, "Danh mục không hợp lệ"],
    ] as const;
    for (const [extra, message] of cases) {
      expect(await createTemplateAction(input(extra))).toEqual(failure(message));
      expect(await updateTemplateAction(input({ id, ...extra }))).toEqual(failure(message));
    }
    expect(await QuickTemplate.countDocuments({ userId: owner.userId })).toBe(1);
  });

  it("updates a template", async () => {
    const id = await create();
    expect((await updateTemplateAction(input({ id, name: "Trà", amount: 20_000 }))).success).toBe(
      true,
    );
    expect(await list()).toMatchObject([{ id, name: "Trà", amount: 20_000 }]);
  });

  it("ignores another user's template", async () => {
    const id = await create();
    const stranger = await seed();
    signedIn.userId = stranger.userId;
    const theirs = input({ id, walletId: stranger.walletId, categoryId: stranger.expenseId });
    expect(await updateTemplateAction(theirs)).toEqual(failure(NOT_FOUND));
    expect(await deleteTemplateAction({ id })).toEqual(failure(NOT_FOUND));
    expect(await recordTemplateAction({ id })).toEqual(failure(NOT_FOUND));
    expect(await list()).toEqual([]);
    expect(await QuickTemplate.countDocuments({ _id: id })).toBe(1);
  });

  it("keeps recorded transactions after deleting the template", async () => {
    const id = await create();
    await recordTemplateAction({ id });
    expect((await deleteTemplateAction({ id })).success).toBe(true);
    expect(await list()).toEqual([]);
    expect(await recorded()).toHaveLength(1);
    expect(await balanceOf(owner.walletId)).toBe(9_965_000);
  });

  it("does not block deleting the wallet or category", async () => {
    await create();
    expect((await deleteCategoryAction(owner.expenseId)).success).toBe(true);
    expect((await archiveWalletAction(owner.walletId)).success).toBe(true);
    expect((await list()).map((item) => item.broken)).toEqual([true]);
  });
});
