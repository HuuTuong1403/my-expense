import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { copyBudgetsAction, listBudgetsAction } from "@/actions/budgets";
import { Budget } from "@/models/budget";
import { Category } from "@/models/category";
import { seed, startDb, stopDb } from "./setup";

const signedIn = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: signedIn.userId } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const january = { year: 2027, month: 1 };
const december = { year: 2026, month: 12 };
const NOTHING = { success: false, error: "Không còn ngân sách nào để dùng lại" };

let userId: string;
let home: string;
let food: string;

const setBudget = (categoryId: string, when: typeof january, amount: number, owner = userId) =>
  Budget.create({ userId: owner, categoryId, ...when, amount } as never);

/** Amounts of January by category. */
async function amounts() {
  const rows = await Budget.find({ userId, ...january }).lean();
  return Object.fromEntries(rows.map((item) => [String(item.categoryId), item.amount]));
}

async function copySource() {
  const result = await listBudgetsAction(january);
  if (!result.success) {
    throw new Error(result.error);
  }
  return result.data.copySource;
}

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-25T03:00:00Z"), toFake: ["Date"] });
  const owner = await seed();
  userId = owner.userId;
  signedIn.userId = userId;
  home = owner.expenseId;
  const category = await Category.create({ userId, name: "Ăn uống", kind: "expense" } as never);
  food = String((category as unknown as { _id: unknown })._id);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("copyBudgetsAction", () => {
  it("copies every budget of the last month", async () => {
    await setBudget(home, december, 5_000_000);
    await setBudget(food, december, 3_000_000);
    expect(await copySource()).toEqual({ ...december, count: 2 });

    expect(await copyBudgetsAction(january)).toEqual({ success: true, data: { copied: 2 } });
    expect(await amounts()).toEqual({ [home]: 5_000_000, [food]: 3_000_000 });
    expect(await copySource()).toBeNull();
  });

  it("keeps what is set and fills what is at 0", async () => {
    await setBudget(home, december, 5_000_000);
    await setBudget(food, december, 3_000_000);
    await setBudget(home, january, 1);
    await setBudget(food, january, 0);
    expect(await copySource()).toEqual({ ...december, count: 1 });

    expect(await copyBudgetsAction(january)).toEqual({ success: true, data: { copied: 1 } });
    expect(await amounts()).toEqual({ [home]: 1, [food]: 3_000_000 });
  });

  it("changes nothing the second time", async () => {
    await setBudget(home, december, 5_000_000);
    await copyBudgetsAction(january);
    expect(await copyBudgetsAction(january)).toEqual(NOTHING);
    expect(await amounts()).toEqual({ [home]: 5_000_000 });
  });

  it("creates no duplicates when run twice at once", async () => {
    await setBudget(home, december, 5_000_000);
    await setBudget(food, december, 3_000_000);
    const results = await Promise.all([copyBudgetsAction(january), copyBudgetsAction(january)]);

    const copied = results.map((item) => (item.success ? item.data.copied : 0));
    expect(copied[0] + copied[1]).toBe(2);
    expect(await Budget.countDocuments({ userId, ...january })).toBe(2);
  });

  it("keeps an amount saved between reading and writing", async () => {
    await setBudget(home, december, 5_000_000);
    await setBudget(food, december, 3_000_000);
    const bulkWrite = Budget.bulkWrite.bind(Budget);
    vi.spyOn(Budget, "bulkWrite").mockImplementationOnce((async (
      ...args: Parameters<typeof bulkWrite>
    ) => {
      await setBudget(home, january, 7);
      return bulkWrite(...args);
    }) as never);

    expect(await copyBudgetsAction(january)).toEqual({ success: true, data: { copied: 1 } });
    expect(await amounts()).toEqual({ [home]: 7, [food]: 3_000_000 });
  });

  it("ignores another user's budgets", async () => {
    const stranger = await seed();
    await setBudget(stranger.expenseId, december, 9, stranger.userId);
    expect(await copySource()).toBeNull();
    expect(await copyBudgetsAction(january)).toEqual(NOTHING);
  });

  it("does nothing for a month that has passed", async () => {
    await setBudget(home, { year: 2026, month: 10 }, 5);
    expect(await copyBudgetsAction({ year: 2026, month: 11 })).toEqual(NOTHING);
  });
});
