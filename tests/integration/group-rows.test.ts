import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupRef, Visitor } from "@/lib/group-access";
import {
  claimMember,
  createGroup,
  releaseMember,
  rotateLink,
  setMode,
  updateGroup,
  type GroupInput,
} from "@/lib/group-members";
import {
  addRow,
  deleteRow,
  setCell,
  type CellChange,
  type RowInput,
  type WriteResult,
} from "@/lib/group-rows";
import { ExpenseGroup } from "@/models/expense-group";
import { GroupExpense } from "@/models/group-expense";
import { startDb, stopDb } from "./setup";

beforeAll(startDb);
afterAll(stopDb);
afterEach(() => {
  vi.restoreAllMocks();
});

const newId = () => String(new mongoose.Types.ObjectId());

let ownerId: string;
let groupId: string;
let token: string;
let channelKey: string;
/** Member ids in column order: An (owner), Bình (holds "dev-b"), Chi (free). */
let ids: string[];

const signedOut = (deviceHash: string | null): Visitor => ({ userId: null, deviceHash });
const nobody = signedOut(null);
const owner = (): Visitor => ({ userId: ownerId, deviceHash: null });
const editor = () => signedOut("dev-b");
const link = (): GroupRef => ({ token });

const input: GroupInput = {
  name: "Đà Lạt",
  members: [{ name: "An" }, { name: "Bình" }, { name: "Chi" }],
  fundEnabled: false,
  fundPerPerson: 0,
};

/** The edit form, keeping the members at these columns. */
const form = (columns: number[], extra: Partial<GroupInput> = {}): GroupInput => ({
  ...input,
  members: columns.map((index) => ({ id: ids[index], name: input.members[index].name })),
  ...extra,
});

const enableFund = () =>
  updateGroup(
    ownerId,
    groupId,
    0,
    form([0, 1, 2], { fundEnabled: true, fundPerPerson: 100_000 }),
  );

const row = (extra: Partial<RowInput> = {}): RowInput => ({
  id: newId(),
  date: "2026-12-31",
  payer: ids[1],
  what: "Ăn tối",
  amount: 90_000,
  shares: {},
  ...extra,
});

const group = async () => (await ExpenseGroup.findById(groupId).lean())!;
const version = async () => (await group()).version;
const rows = () => GroupExpense.find({ groupId }).sort({ _id: 1 }).lean();
const cells = async (id: string) => {
  const found = (await GroupExpense.findById(id).lean())!;
  const { date, payer, what, amount, shares } = found;
  return { date, payer, what, amount, shares };
};
const snapshot = async () => ({ group: await group(), rows: await rows() });

/** A row written past the functions under test; leaves `version` alone. */
async function seedRow(extra: Partial<RowInput> = {}): Promise<string> {
  const { id, ...fields } = row(extra);
  await GroupExpense.create({ _id: id, groupId, ...fields });
  return id;
}

const fillRows = (count: number) =>
  GroupExpense.insertMany(
    Array.from({ length: count }, () => ({ groupId, date: "2026-12-31" })),
  );

const ok = (expected: number) => ({ version: expected, channelKey });
const succeeded = (result: WriteResult) => typeof result === "object";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Pauses the next call of a model method, inside whatever transaction made it,
 * until `release`. `reached` resolves when the call arrives.
 */
function holdOnce(method: "create" | "updateOne" | "deleteOne" | "countDocuments") {
  let arrive!: () => void;
  let release!: () => void;
  const reached = new Promise<void>((resolve) => (arrive = resolve));
  const gate = new Promise<void>((resolve) => (release = resolve));
  const target = GroupExpense as unknown as Record<string, (...args: unknown[]) => unknown>;
  const original = target[method].bind(GroupExpense);
  const pause = async () => {
    arrive();
    await gate;
  };
  vi.spyOn(target, method).mockImplementationOnce((...args: unknown[]) => {
    if (method !== "countDocuments") return pause().then(() => original(...args));
    // countDocuments is used as a query: `.session(session)`.
    return {
      session: async (session: mongoose.ClientSession) => {
        await pause();
        return (original(...args) as mongoose.Query<number, unknown>).session(session);
      },
    };
  });
  return { reached, release };
}

/** true if the promise is still pending after a while, i.e. it is blocked. */
async function stillPending(promise: Promise<unknown>): Promise<boolean> {
  return Promise.race([promise.then(() => false), sleep(300).then(() => true)]);
}

beforeEach(async () => {
  await ExpenseGroup.deleteMany({});
  await GroupExpense.deleteMany({});
  ownerId = newId();
  groupId = await createGroup(ownerId, input);
  const created = await group();
  token = created.linkToken;
  channelKey = created.channelKey;
  ids = created.members.map((item) => String(item._id));
  await claimMember(token, ids[1], editor());
  await ExpenseGroup.updateOne({ _id: groupId }, { $set: { version: 0 } });
});

describe("addRow", () => {
  it("writes the row with its id and bumps the version once", async () => {
    const added = row({ shares: { [ids[1]]: 0, [ids[2]]: 50_000 } });
    expect(await addRow(link(), editor(), added)).toEqual(ok(1));
    const stored = await rows();
    expect(stored).toHaveLength(1);
    expect(String(stored[0]._id)).toBe(added.id);
    expect(String(stored[0].groupId)).toBe(groupId);
    const { id, ...fields } = added;
    expect(await cells(id)).toEqual(fields);
    expect(await version()).toBe(1);
  });

  it("lets the owner write by group id and by link, in both modes", async () => {
    expect(await addRow({ groupId }, owner(), row())).toEqual(ok(1));
    expect(await addRow(link(), owner(), row())).toEqual(ok(2));
    await setMode(ownerId, groupId, "read");
    expect(await addRow({ groupId }, owner(), row())).toEqual(ok(4));
    expect(await rows()).toHaveLength(3);
  });

  it("accepts no payer, and the fund only while it is on", async () => {
    expect(await addRow(link(), editor(), row({ payer: null }))).toEqual(ok(1));
    expect(await addRow(link(), editor(), row({ payer: "fund" }))).toBe("invalid");
    expect(await version()).toBe(1);
    await enableFund();
    expect(await addRow(link(), editor(), row({ payer: "fund" }))).toEqual(ok(3));
  });

  it("refuses a payer or a typed cell of nobody in the group", async () => {
    const before = await snapshot();
    const bad: Partial<RowInput>[] = [
      { payer: newId() },
      { payer: "" },
      { shares: { [newId()]: 1 } },
      { shares: { [ids[1]]: 1, "a.b": 1 } },
    ];
    for (const extra of bad) {
      expect(await addRow(link(), editor(), row(extra)), JSON.stringify(extra)).toBe("invalid");
    }
    expect(await addRow(link(), editor(), row({ id: "nope" }))).toBe("invalid");
    expect(await snapshot()).toEqual(before);
  });

  it("keeps the validators of the schema and writes nothing", async () => {
    const before = await snapshot();
    for (const extra of [{ amount: -1 }, { amount: 0.5 }, { shares: { [ids[1]]: -1 } }]) {
      await expect(addRow(link(), editor(), row(extra))).rejects.toThrow();
    }
    await expect(addRow(link(), editor(), row({ what: "x".repeat(201) }))).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it("writes nothing when the same id is sent again", async () => {
    const added = row();
    await addRow(link(), editor(), added);
    await setCell(link(), editor(), added.id, { field: "what", value: "Đã sửa" });
    const before = await snapshot();
    expect(await addRow(link(), editor(), added)).toEqual(ok(2));
    expect(await snapshot()).toEqual(before);
    // Access is still checked.
    expect(await addRow(link(), nobody, added)).toBe("denied");
  });

  it("does not take the id of a row of another group", async () => {
    const other = await createGroup(ownerId, input);
    const added = row({ payer: null });
    await addRow({ groupId: other }, owner(), added);
    const before = await snapshot();
    expect(await addRow(link(), editor(), added)).toBe("invalid");
    expect(await snapshot()).toEqual(before);
    expect(await GroupExpense.countDocuments({ groupId: other })).toBe(1);
  });

  it("succeeds twice and writes one row when the same call runs twice at once", async () => {
    const added = row();
    const held = holdOnce("create");
    const first = addRow(link(), editor(), added);
    await held.reached;
    const second = addRow(link(), editor(), added);
    expect(await stillPending(second)).toBe(true);
    held.release();
    expect(await Promise.all([first, second])).toEqual([ok(1), ok(1)]);
    expect(await rows()).toHaveLength(1);
    expect(await version()).toBe(1);
  });

  it("is invalid when another group takes the id while the row is being written", async () => {
    const other = await createGroup(ownerId, input);
    const added = row();
    const held = holdOnce("create");
    const writing = addRow(link(), editor(), added);
    await held.reached;
    await GroupExpense.collection.insertOne({
      _id: new mongoose.Types.ObjectId(added.id),
      groupId: new mongoose.Types.ObjectId(other),
    });
    held.release();
    expect(await writing).toBe("invalid");
    expect(await rows()).toHaveLength(0);
    expect(await version()).toBe(0);
  });

  it("stops at 500 rows, but still repeats one of them", async () => {
    await fillRows(499);
    const last = row();
    expect(await addRow(link(), editor(), last)).toEqual(ok(1));
    expect(await addRow(link(), editor(), row())).toBe("full");
    expect(await addRow(link(), editor(), last)).toEqual(ok(1));
    expect(await rows()).toHaveLength(500);
    expect(await version()).toBe(1);
  });

  it("does not pass 500 rows with two adds at once", async () => {
    await fillRows(499);
    const held = holdOnce("create");
    const first = addRow(link(), editor(), row());
    await held.reached;
    const second = addRow(link(), editor(), row());
    expect(await stillPending(second)).toBe(true);
    held.release();
    expect(await Promise.all([first, second])).toEqual([ok(1), "full"]);
    expect(await rows()).toHaveLength(500);
  });
});

describe("setCell", () => {
  let rowId: string;
  beforeEach(async () => {
    rowId = await seedRow();
  });

  const set = (change: CellChange) => setCell(link(), editor(), rowId, change);

  it("writes each kind of cell and only that one", async () => {
    let expected = await cells(rowId);
    const changes: [CellChange, Partial<typeof expected>][] = [
      [{ field: "date", value: "2027-01-02" }, { date: "2027-01-02" }],
      [{ field: "what", value: "Xăng" }, { what: "Xăng" }],
      [{ field: "what", value: "" }, { what: "" }],
      [{ field: "payer", value: ids[2] }, { payer: ids[2] }],
      [{ field: "payer", value: null }, { payer: null }],
      [{ field: "amount", value: 120_000 }, { amount: 120_000 }],
      [{ field: "share", memberId: ids[0], value: 10_000 }, { shares: { [ids[0]]: 10_000 } }],
      [
        { field: "share", memberId: ids[2], value: 0 },
        { shares: { [ids[0]]: 10_000, [ids[2]]: 0 } },
      ],
      [{ field: "share", memberId: ids[0], value: null }, { shares: { [ids[2]]: 0 } }],
      // Already automatic: still a successful write.
      [{ field: "share", memberId: ids[0], value: null }, {}],
      [{ field: "share", memberId: ids[2], value: null }, { shares: {} }],
    ];
    for (const [index, [change, patch]] of changes.entries()) {
      expect(await set(change), JSON.stringify(change)).toEqual(ok(index + 1));
      expected = { ...expected, ...patch };
      expect(await cells(rowId), JSON.stringify(change)).toEqual(expected);
    }
  });

  it("takes the fund as payer only while it is on", async () => {
    expect(await set({ field: "payer", value: "fund" })).toBe("invalid");
    expect(await version()).toBe(0);
    await enableFund();
    expect(await set({ field: "payer", value: "fund" })).toEqual(ok(2));
  });

  it("refuses a payer or a cell of nobody in the group, and an unknown field", async () => {
    const before = await snapshot();
    const bad = [
      { field: "payer", value: newId() },
      { field: "payer", value: "" },
      { field: "share", memberId: newId(), value: 1 },
      { field: "share", memberId: newId(), value: null },
      { field: "share", memberId: "", value: 1 },
      { field: "share", memberId: `${ids[0]}.x`, value: 1 },
      { field: "groupId", value: newId() },
      { field: "shares", value: {} },
    ] as unknown as CellChange[];
    for (const change of bad) {
      expect(await set(change), JSON.stringify(change)).toBe("invalid");
    }
    expect(await snapshot()).toEqual(before);
  });

  it("keeps the validators of the schema and writes nothing", async () => {
    const before = await snapshot();
    const bad: CellChange[] = [
      { field: "amount", value: -1 },
      { field: "amount", value: 0.5 },
      { field: "what", value: "x".repeat(201) },
      { field: "date", value: "" },
      { field: "share", memberId: ids[0], value: -1 },
      { field: "share", memberId: ids[0], value: 0.5 },
    ];
    for (const change of bad) {
      await expect(set(change), JSON.stringify(change)).rejects.toThrow();
    }
    expect(await snapshot()).toEqual(before);
  });

  it("keeps both of two cells of one row written at once", async () => {
    const pairs: [CellChange, CellChange][] = [
      [
        { field: "what", value: "Xăng" },
        { field: "amount", value: 7 },
      ],
      [
        { field: "share", memberId: ids[0], value: 1 },
        { field: "share", memberId: ids[2], value: 2 },
      ],
    ];
    for (const [one, two] of pairs) {
      const held = holdOnce("updateOne");
      const first = set(one);
      await held.reached;
      const second = set(two);
      expect(await stillPending(second)).toBe(true);
      held.release();
      expect([await first, await second].map(succeeded)).toEqual([true, true]);
    }
    expect(await cells(rowId)).toMatchObject({
      what: "Xăng",
      amount: 7,
      shares: { [ids[0]]: 1, [ids[2]]: 2 },
    });
    expect(await version()).toBe(4);
  });

  it("is gone for a bad id, a missing row or a row of another group", async () => {
    const other = await createGroup(ownerId, input);
    const foreign = row({ payer: null });
    await addRow({ groupId: other }, owner(), foreign);
    const before = await snapshot();
    const change: CellChange = { field: "amount", value: 1 };
    for (const id of ["nope", "", newId(), foreign.id]) {
      expect(await setCell(link(), editor(), id, change), id).toBe("gone");
      expect(await setCell({ groupId }, owner(), id, change), id).toBe("gone");
    }
    expect(await snapshot()).toEqual(before);
    expect((await cells(foreign.id)).amount).toBe(90_000);
  });
});

describe("deleteRow", () => {
  it("deletes, is gone the second time, and addRow brings the row back", async () => {
    const added = row({ shares: { [ids[0]]: 0 } });
    await addRow(link(), editor(), added);
    expect(await deleteRow(link(), editor(), added.id)).toEqual(ok(2));
    expect(await rows()).toHaveLength(0);
    expect(await deleteRow(link(), editor(), added.id)).toBe("gone");
    expect(await setCell(link(), editor(), added.id, { field: "amount", value: 1 })).toBe("gone");
    expect(await version()).toBe(2);
    // Undo sends the same row with the same id.
    expect(await addRow(link(), editor(), added)).toEqual(ok(3));
    const { id, ...fields } = added;
    expect(await cells(id)).toEqual(fields);
  });

  it("does not reach another group, and is gone for a bad id", async () => {
    const other = await createGroup(ownerId, input);
    const foreign = row({ payer: null });
    await addRow({ groupId: other }, owner(), foreign);
    for (const id of ["nope", foreign.id]) {
      expect(await deleteRow(link(), editor(), id)).toBe("gone");
      expect(await deleteRow({ groupId }, owner(), id)).toBe("gone");
    }
    expect(await GroupExpense.countDocuments({ groupId: other })).toBe(1);
    expect(await version()).toBe(0);
  });
});

describe("access", () => {
  async function expectDenied(ref: () => GroupRef, visitor: Visitor) {
    const rowId = await seedRow();
    const before = await snapshot();
    expect(await addRow(ref(), visitor, row())).toBe("denied");
    expect(await setCell(ref(), visitor, rowId, { field: "amount", value: 1 })).toBe("denied");
    expect(await deleteRow(ref(), visitor, rowId)).toBe("denied");
    expect(await snapshot()).toEqual(before);
  }

  it("denies a reader", async () => {
    await setMode(ownerId, groupId, "read");
    await expectDenied(link, editor());
    await expectDenied(link, nobody);
  });

  it("denies a visitor without a name", async () => {
    await expectDenied(link, nobody);
    await expectDenied(link, signedOut("dev-x"));
    await expectDenied(link, { userId: newId(), deviceHash: null });
  });

  it("denies an old link", async () => {
    await rotateLink(ownerId, groupId);
    await expectDenied(link, editor());
    await expectDenied(link, owner());
  });

  it("denies a removed device", async () => {
    await releaseMember(ownerId, groupId, ids[1]);
    await expectDenied(link, editor());
  });

  it("denies a group id to everybody but the owner", async () => {
    await expectDenied(() => ({ groupId }), editor());
    await expectDenied(() => ({ groupId }), { userId: newId(), deviceHash: "dev-b" });
    await expectDenied(() => ({ groupId: "nope" }), owner());
  });
});

describe("writing while the group changes", () => {
  let rowId: string;
  beforeEach(async () => {
    rowId = await seedRow();
  });

  const amount = (value: number): CellChange => ({ field: "amount", value });

  it("lets no write through once the mode is read", async () => {
    let atChange: unknown;
    const writes = Array.from({ length: 10 }, (_, index) =>
      setCell(link(), editor(), rowId, amount(index + 1)),
    );
    const changing = setMode(ownerId, groupId, "read").then(async () => {
      atChange = await cells(rowId);
    });
    const [results] = await Promise.all([Promise.all(writes), changing]);
    expect(results.filter((result) => !succeeded(result) && result !== "denied")).toEqual([]);
    expect(await cells(rowId)).toEqual(atChange);
    expect(await version()).toBe(results.filter(succeeded).length + 1);
    expect(await setCell(link(), editor(), rowId, amount(99))).toBe("denied");
  });

  it("makes setMode wait for a write already under way", async () => {
    const held = holdOnce("updateOne");
    const writing = setCell(link(), editor(), rowId, amount(1));
    await held.reached;
    const changing = setMode(ownerId, groupId, "read");
    expect(await stillPending(changing)).toBe(true);
    held.release();
    expect(await writing).toEqual(ok(1));
    expect(await changing).toBe(true);
    expect(await version()).toBe(2);
    expect((await cells(rowId)).amount).toBe(1);
  });

  it("denies a write that arrives while the mode is being changed", async () => {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      await ExpenseGroup.updateOne(
        { _id: groupId },
        { $set: { mode: "read" }, $inc: { version: 1 } },
        { session },
      );
      const writing = setCell(link(), editor(), rowId, amount(1));
      expect(await stillPending(writing)).toBe(true);
      await session.commitTransaction();
      expect(await writing).toBe("denied");
    } finally {
      await session.endSession();
    }
    expect((await cells(rowId)).amount).toBe(90_000);
    expect(await version()).toBe(1);
  });

  // Chi (ids[2]) is in no row until the write under test names them.
  // The last value is the model method that writes the row.
  const naming: [string, "create" | "updateOne", () => Promise<WriteResult>][] = [
    ["a new row paid by them", "create", () => addRow(link(), editor(), row({ payer: ids[2] }))],
    [
      "a new row with a cell of theirs",
      "create",
      () => addRow(link(), editor(), row({ shares: { [ids[2]]: 0 } })),
    ],
    [
      "a payer cell",
      "updateOne",
      () => setCell(link(), editor(), rowId, { field: "payer", value: ids[2] }),
    ],
    [
      "a typed cell",
      "updateOne",
      () => setCell(link(), editor(), rowId, { field: "share", memberId: ids[2], value: 0 }),
    ],
  ];

  describe.each(naming)("naming a person in %s", (_, method, write) => {
    it("is invalid while they are being removed", async () => {
      const held = holdOnce("countDocuments");
      const removing = updateGroup(ownerId, groupId, 0, form([0, 1]));
      await held.reached;
      const writing = write();
      expect(await stillPending(writing)).toBe(true);
      held.release();
      expect(await removing).toBe("ok");
      expect(await writing).toBe("invalid");
      expect((await group()).members).toHaveLength(2);
      expect(
        await GroupExpense.countDocuments({
          $or: [{ payer: ids[2] }, { [`shares.${ids[2]}`]: { $exists: true } }],
        }),
      ).toBe(0);
    });

    it("keeps them from being removed once under way", async () => {
      const held = holdOnce(method);
      const writing = write();
      await held.reached;
      const removing = updateGroup(ownerId, groupId, 0, form([0, 1]));
      expect(await stillPending(removing)).toBe(true);
      held.release();
      expect(succeeded(await writing)).toBe(true);
      expect(await removing).toEqual({ memberInUse: "Chi", rows: 1 });
      expect((await group()).members).toHaveLength(3);
    });
  });
});
