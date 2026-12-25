import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCategoryAction } from "@/actions/categories";
import {
  confirmRecurringAction,
  createRecurringAction,
  deleteRecurringAction,
  listRecurringAction,
  runRecurringAction,
  setRecurringStatusAction,
  skipRecurringAction,
  updateRecurringAction,
} from "@/actions/recurring";
import { archiveWalletAction } from "@/actions/wallets";
import type { RuleDoc } from "@/lib/recurring-runner";
import { Category } from "@/models/category";
import { RecurringRule } from "@/models/recurring-rule";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import { balanceOf, createRule, reloadRule, seed, startDb, stopDb } from "./setup";

const signedIn = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: signedIn.userId } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const today = "2026-12-25";
let owner: Awaited<ReturnType<typeof seed>>;

const failure = (error: string) => ({ success: false, error });
const recorded = () => Transaction.find({ userId: owner.userId }).lean();

const createInput = (extra: Record<string, unknown> = {}) => ({
  name: "Tiền nhà",
  type: "expense",
  amount: 100_000,
  walletId: owner.walletId,
  categoryId: owner.expenseId,
  frequency: "month",
  startDate: today,
  mode: "auto",
  ...extra,
});

const updateInput = (rule: RuleDoc, extra: Record<string, unknown> = {}) => ({
  id: String(rule._id),
  name: rule.name,
  type: rule.type,
  amount: rule.amount,
  walletId: String(rule.walletId),
  categoryId: String(rule.categoryId),
  frequency: rule.frequency,
  mode: rule.mode,
  nextDate: rule.nextDate,
  previousNextDate: rule.nextDate,
  ...extra,
});

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  owner = await seed();
  signedIn.userId = owner.userId;
  // 10:00 in Vietnam
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T03:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createRecurringAction", () => {
  it("records an automatic rule that starts today right away", async () => {
    expect(await createRecurringAction(createInput())).toEqual({
      success: true,
      data: { created: 1 },
    });
    expect(await recorded()).toHaveLength(1);
    expect(await balanceOf(owner.walletId)).toBe(9_900_000);
  });

  it("does not record a rule that starts later or only reminds", async () => {
    await createRecurringAction(createInput({ startDate: "2026-12-26" }));
    await createRecurringAction(createInput({ mode: "confirm" }));
    expect(await recorded()).toHaveLength(0);
  });

  it("rejects a start date in the past", async () => {
    expect(await createRecurringAction(createInput({ startDate: "2026-12-24" }))).toEqual(
      failure("Ngày bắt đầu phải từ hôm nay trở đi"),
    );
  });

  it("rejects wallets that cannot be used", async () => {
    const other = await seed();
    const archived = await Wallet.create({ userId: owner.userId, name: "Cũ", type: "cash", isArchived: true });
    const savings = await Wallet.create({ userId: owner.userId, name: "Sổ", type: "savings" });
    for (const walletId of [other.walletId, String(archived._id), String(savings._id)]) {
      expect(await createRecurringAction(createInput({ walletId }))).toEqual(
        failure("Ví không hợp lệ"),
      );
    }
  });

  it("rejects categories of someone else or of the other kind", async () => {
    const other = await seed();
    for (const categoryId of [other.expenseId, owner.incomeId]) {
      expect(await createRecurringAction(createInput({ categoryId }))).toEqual(
        failure("Danh mục không hợp lệ"),
      );
    }
    expect(await RecurringRule.countDocuments({ userId: owner.userId })).toBe(0);
  });

  it("stops at 100 rules", async () => {
    const rule = await createRule(owner, { status: "paused" });
    const copies = Array.from({ length: 99 }, () => ({ ...rule, _id: undefined }));
    await RecurringRule.insertMany(copies.map(({ _id, ...copy }) => (void _id, copy)));
    expect(await createRecurringAction(createInput())).toEqual(
      failure("Tối đa 100 khoản định kỳ"),
    );
  });
});

describe("updateRecurringAction", () => {
  it("keeps the schedule when only the amount changes, even if overdue", async () => {
    const rule = await createRule(owner, { mode: "confirm" });
    const result = await updateRecurringAction(updateInput(rule, { amount: 200_000 }));
    expect(result.success).toBe(true);
    expect(await reloadRule(rule._id)).toMatchObject({
      amount: 200_000,
      startDate: "2026-10-01",
      nextDate: "2026-10-01",
    });
  });

  it("re-anchors when the frequency or next date changes", async () => {
    const rule = await createRule(owner, { startDate: "2026-10-31", nextDate: "2026-12-31" });
    await updateRecurringAction(updateInput(rule, { nextDate: "2027-01-05" }));
    expect(await reloadRule(rule._id)).toMatchObject({
      startDate: "2027-01-05",
      nextDate: "2027-01-05",
    });

    const moved = await reloadRule(rule._id);
    await updateRecurringAction(updateInput(moved, { frequency: "week" }));
    expect(await reloadRule(rule._id)).toMatchObject({
      frequency: "week",
      startDate: "2027-01-05",
    });
  });

  it("rejects a new next date in the past", async () => {
    const rule = await createRule(owner, { nextDate: "2027-01-01" });
    expect(
      await updateRecurringAction(updateInput(rule, { nextDate: "2026-12-24" })),
    ).toEqual(failure("Kỳ tiếp theo phải từ hôm nay trở đi"));
  });

  it("rejects moving back to today when today is already recorded", async () => {
    await createRecurringAction(createInput());
    const rule = (await RecurringRule.findOne({ userId: owner.userId }).lean()) as unknown as RuleDoc;
    expect(await updateRecurringAction(updateInput(rule, { nextDate: today }))).toEqual(
      failure("Kỳ ngày này đã được ghi"),
    );
    expect((await reloadRule(rule._id)).nextDate).toBe("2027-01-25");
  });

  it("rejects a form opened before the rule moved on", async () => {
    const rule = await createRule(owner);
    const staleForm = updateInput(rule, { amount: 1 });
    await runRecurringAction();
    expect(await updateRecurringAction(staleForm)).toEqual(
      failure("Khoản này vừa thay đổi, hãy mở lại để sửa"),
    );
    expect(await reloadRule(rule._id)).toMatchObject({ amount: 100_000, nextDate: "2027-01-01" });
  });

  it("records waiting periods when switched to automatic", async () => {
    const rule = await createRule(owner, { mode: "confirm" });
    expect(await updateRecurringAction(updateInput(rule, { mode: "auto" }))).toEqual({
      success: true,
      data: { created: 3 },
    });
  });

  it("clears the issue but stays paused", async () => {
    const rule = await createRule(owner, { status: "paused", issue: "wallet" });
    await updateRecurringAction(updateInput(rule));
    expect(await reloadRule(rule._id)).toMatchObject({ status: "paused", issue: null });
  });
});

describe("setRecurringStatusAction", () => {
  const setStatus = (rule: RuleDoc, status: string) =>
    setRecurringStatusAction({ id: String(rule._id), status });

  it("resumes at the next period without catching up", async () => {
    const rule = await createRule(owner, { status: "paused", issue: "wallet" });
    expect(await setStatus(rule, "active")).toEqual({ success: true, data: { created: 0 } });
    expect(await reloadRule(rule._id)).toMatchObject({
      status: "active",
      issue: null,
      nextDate: "2027-01-01",
      startDate: "2026-10-01",
    });
  });

  it("records today when resuming on a due day", async () => {
    const rule = await createRule(owner, {
      startDate: "2026-10-25",
      nextDate: "2026-10-25",
      status: "paused",
    });
    expect(await setStatus(rule, "active")).toEqual({ success: true, data: { created: 1 } });
  });

  it("does not record today twice when paused and resumed the same day", async () => {
    await createRecurringAction(createInput());
    const rule = (await RecurringRule.findOne({ userId: owner.userId }).lean()) as unknown as RuleDoc;
    await setStatus(rule, "paused");
    expect(await setStatus(rule, "active")).toEqual({ success: true, data: { created: 0 } });
    expect((await reloadRule(rule._id)).nextDate).toBe("2027-01-25");
    expect(await recorded()).toHaveLength(1);
  });

  it("refuses to resume while the wallet is still archived", async () => {
    const rule = await createRule(owner, { status: "paused", issue: "wallet" });
    await Wallet.updateOne({ _id: owner.walletId }, { isArchived: true });
    expect(await setStatus(rule, "active")).toEqual(
      failure("Ví không còn dùng được, hãy sửa khoản định kỳ"),
    );
    expect((await reloadRule(rule._id)).status).toBe("paused");
  });

  it("leaves an active overdue rule alone when asked to resume it", async () => {
    const rule = await createRule(owner, { mode: "confirm" });
    await setStatus(rule, "active");
    expect((await reloadRule(rule._id)).nextDate).toBe("2026-10-01");
  });
});

describe("deleteRecurringAction", () => {
  it("keeps recorded transactions and the balance", async () => {
    const rule = await createRule(owner);
    await runRecurringAction();
    expect(await deleteRecurringAction({ id: String(rule._id) })).toEqual({ success: true });
    expect(await reloadRule(rule._id)).toBeNull();
    expect(await recorded()).toHaveLength(3);
    expect(await balanceOf(owner.walletId)).toBe(9_700_000);
  });
});

describe("confirm and skip", () => {
  let rule: RuleDoc;
  beforeEach(async () => {
    rule = await createRule(owner, { mode: "confirm" });
  });
  const period = (extra: Record<string, unknown> = {}) => ({
    id: String(rule._id),
    date: "2026-10-01",
    ...extra,
  });

  it("records a period once when confirmed twice", async () => {
    expect(await confirmRecurringAction(period())).toEqual({ success: true });
    expect(await confirmRecurringAction(period())).toEqual(failure("Kỳ này đã được xử lý"));
    expect(await recorded()).toHaveLength(1);
  });

  it("uses the edited amount and date", async () => {
    await confirmRecurringAction(period({ amount: 150_000, occurredDate: "2026-10-03" }));
    const [row] = await recorded();
    expect(row.amount).toBe(150_000);
    expect(row.occurredAt.toISOString()).toBe("2026-10-03T01:00:00.000Z");
    expect(row.recurringDate).toBe("2026-10-01");
  });

  it("rejects a recording date after today", async () => {
    expect(await confirmRecurringAction(period({ occurredDate: "2026-12-26" }))).toEqual(
      failure("Ngày ghi không được sau hôm nay"),
    );
  });

  it("rejects a period that is not due", async () => {
    await RecurringRule.updateOne({ _id: rule._id }, { nextDate: "2027-01-01" });
    const early = period({ date: "2027-01-01" });
    expect(await confirmRecurringAction(early)).toEqual(failure("Kỳ này chưa đến hạn"));
    expect(await skipRecurringAction(early)).toEqual(failure("Kỳ này chưa đến hạn"));
  });

  it("explains when the wallet or category is gone", async () => {
    await Category.deleteOne({ _id: owner.expenseId });
    expect(await confirmRecurringAction(period())).toEqual(
      failure("Danh mục không còn dùng được, hãy sửa khoản định kỳ"),
    );
    await Wallet.updateOne({ _id: owner.walletId }, { isArchived: true });
    expect(await confirmRecurringAction(period())).toEqual(
      failure("Ví không còn dùng được, hãy sửa khoản định kỳ"),
    );
    expect(await recorded()).toHaveLength(0);
    expect((await reloadRule(rule._id)).nextDate).toBe("2026-10-01");
  });

  it("skips a period once", async () => {
    expect(await skipRecurringAction(period())).toEqual({ success: true });
    expect(await skipRecurringAction(period())).toEqual(failure("Kỳ này đã được xử lý"));
    expect(await recorded()).toHaveLength(0);
  });
});

it("never touches rules of someone else", async () => {
  const rule = await createRule(await seed(), { mode: "confirm" });
  const id = String(rule._id);
  const missing = failure("Không tìm thấy khoản định kỳ");
  expect(
    await updateRecurringAction(
      updateInput(rule, { walletId: owner.walletId, categoryId: owner.expenseId }),
    ),
  ).toEqual(missing);
  expect(await setRecurringStatusAction({ id, status: "paused" })).toEqual(missing);
  expect(await deleteRecurringAction({ id })).toEqual(missing);
  expect(await confirmRecurringAction({ id, date: "2026-10-01" })).toEqual(missing);
  expect(await skipRecurringAction({ id, date: "2026-10-01" })).toEqual(missing);
  expect(await reloadRule(id)).toEqual(rule);
});

describe("wallets and categories in use", () => {
  it("does not archive or delete a wallet that rules use", async () => {
    await createRule(owner);
    await createRule(owner, { status: "paused" });
    expect(await archiveWalletAction(owner.walletId)).toEqual(
      failure("Ví đang dùng cho 2 khoản định kỳ. Hãy đổi ví hoặc xóa các khoản đó trước."),
    );
    expect(await Wallet.findById(owner.walletId).lean()).toMatchObject({ isArchived: false });
  });

  it("does not delete a parent category whose child is used", async () => {
    const child = await Category.create({
      userId: owner.userId,
      name: "Thuê nhà",
      kind: "expense",
      parentId: owner.expenseId,
    });
    await createRule(owner, { categoryId: child._id });
    expect(await deleteCategoryAction(owner.expenseId)).toEqual(
      failure("Danh mục đang dùng cho 1 khoản định kỳ. Hãy đổi danh mục hoặc xóa các khoản đó trước."),
    );
    expect(await Category.countDocuments({ userId: owner.userId })).toBe(3);
  });
});

describe("listRecurringAction", () => {
  it("lists rules by next date with names, waiting periods and monthly totals", async () => {
    await createRule(owner, { name: "Sau", nextDate: "2027-01-01", amount: 300_000 });
    await createRule(owner, { name: "Nhắc", mode: "confirm" });
    await createRule(owner, { name: "Dừng", status: "paused", nextDate: "2027-02-01" });
    await createRule(owner, {
      name: "Lương",
      type: "income",
      categoryId: owner.incomeId,
      nextDate: "2027-03-01",
      frequency: "year",
      amount: 1_200_000,
    });
    await createRule(await seed());

    const result = await listRecurringAction();
    expect(result.data).toMatchObject({
      today,
      monthlyExpense: 400_000,
      monthlyIncome: 100_000,
    });
    expect(result.data?.rules.map((rule) => [rule.name, rule.pendingCount])).toEqual([
      ["Nhắc", 3],
      ["Sau", 0],
      ["Dừng", 0],
      ["Lương", 0],
    ]);
    expect(result.data?.rules[0]).toMatchObject({
      walletName: "Tiền mặt",
      categoryName: "Nhà ở",
      walletId: owner.walletId,
    });
  });
});

it("runRecurringAction reports what it did for the signed-in user", async () => {
  await createRule(owner);
  expect(await runRecurringAction()).toEqual({
    success: true,
    data: { created: 3, paused: 0, failed: 0 },
  });
});
