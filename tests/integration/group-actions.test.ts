import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addRowAction,
  claimMemberAction,
  deleteRowAction,
  getGroupViewAction,
  getRealtimeGrantAction,
  setCellAction,
} from "@/actions/group-sheet";
import {
  createGroupAction,
  deleteGroupAction,
  listGroupsAction,
  releaseMemberAction,
  rotateGroupLinkAction,
  setGroupModeAction,
  updateGroupAction,
} from "@/actions/groups";
import type { GroupRef } from "@/lib/group-access";
import { findOwnGroupId } from "@/lib/group-link";
import type { CellChange, RowInput } from "@/lib/group-rows";
import { ExpenseGroup } from "@/models/expense-group";
import { GroupExpense } from "@/models/group-expense";
import type { GroupSheet, GroupView } from "@/types";
import { startDb, stopDb } from "./setup";

interface CookieCall {
  name: string;
  value: string;
  options: Record<string, unknown>;
}

const state = vi.hoisted(() => ({
  userId: "",
  cookies: new Map<string, string>(),
  cookieCalls: [] as { name: string; value: string; options: Record<string, unknown> }[],
  tasks: [] as Promise<unknown>[],
}));

vi.mock("@/auth", () => ({
  auth: async () => (state.userId ? { user: { id: state.userId } } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = state.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string, options: Record<string, unknown>) => {
      state.cookies.set(name, value);
      state.cookieCalls.push({ name, value, options });
    },
  }),
}));
vi.mock("next/server", () => ({
  after: (task: () => unknown) => {
    state.tasks.push(Promise.resolve(task()));
  },
}));

const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 201 }));

const newId = () => String(new mongoose.Types.ObjectId());
const failure = (error: string) => ({ success: false, error });
const done = { success: true };
/** A write of the sheet, with the version that includes it. */
const written = (version: number) => ({ success: true, data: { version } });
const invalid = failure("Dữ liệu không hợp lệ");
const missing = failure("Không tìm thấy nhóm");
const denied = failure("Bạn không còn quyền sửa bảng này");
const signedOut = failure("Phiên đăng nhập đã hết hạn, hãy đăng nhập lại");
const gone = failure("Dòng này vừa bị xóa");

/** The device cookies of the visitors in these tests. */
const DEVICE_B = "b".repeat(43);
const DEVICE_C = "c".repeat(43);
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

let ownerId: string;
let groupId: string;
let token: string;
let channelKey: string;
/** Member ids in column order: An (owner), Bình, Chi. */
let ids: string[];

function asOwner() {
  state.userId = ownerId;
  state.cookies.clear();
}
function asGuest(device?: string, userId = "") {
  state.userId = userId;
  state.cookies.clear();
  if (device !== undefined) state.cookies.set("group_device", device);
}

const link = (): GroupRef => ({ token });

const input = (extra: Record<string, unknown> = {}) => ({
  name: "Đà Lạt",
  members: [{ name: "An" }, { name: "Bình" }, { name: "Chi" }],
  fundEnabled: false,
  fundPerPerson: 0,
  ...extra,
});

const updateInput = (extra: Record<string, unknown> = {}) => ({
  ...input({
    members: [
      { id: ids[0], name: "An" },
      { id: ids[1], name: "Bình" },
      { id: ids[2], name: "Chi" },
    ],
  }),
  id: groupId,
  settingsVersion: 0,
  ...extra,
});

const row = (extra: Record<string, unknown> = {}) =>
  ({
    id: newId(),
    date: "2026-12-31",
    payer: ids[1],
    what: "Ăn tối",
    amount: 90_000,
    shares: {},
    ...extra,
  }) as RowInput;

const stored = async () => (await ExpenseGroup.findById(groupId).lean())!;
const rows = () => GroupExpense.find({ groupId }).sort({ _id: 1 }).lean();

/** What was published so far, once the work queued with after() has finished. */
async function announced() {
  await Promise.all(state.tasks);
  return fetchMock.mock.calls.map(([url, init]) => ({
    channel: decodeURIComponent(new URL(String(url)).pathname.split("/")[2]),
    version: (JSON.parse(JSON.parse(String(init!.body)).data) as { version: number }).version,
  }));
}

function forget() {
  fetchMock.mockClear();
  state.tasks.length = 0;
  state.cookieCalls.length = 0;
}

async function view(ref: GroupRef = link()): Promise<GroupView> {
  const result = await getGroupViewAction(ref);
  if (!result.success) throw new Error(result.error);
  return result.data!;
}

async function sheet(ref: GroupRef = link()): Promise<GroupSheet> {
  const data = await view(ref);
  if (data.state !== "sheet") throw new Error(`state is ${data.state}`);
  return data.sheet;
}

/** Names Bình for device B, and Chi for device C when the group is to be full. */
async function claim(device: string, index: number) {
  asGuest(device);
  expect(await claimMemberAction({ token, memberId: ids[index] })).toEqual(done);
}

function expectNoSecrets(value: unknown) {
  const text = JSON.stringify(value);
  for (const word of ["deviceHash", "userId", "ownerId", "channelKey", "linkToken"]) {
    expect(text).not.toContain(word);
  }
  expect(text).not.toContain(channelKey);
  expect(text).not.toContain(ownerId);
  expect(text).not.toContain(sha(DEVICE_B));
}

beforeAll(startDb);
afterAll(stopDb);

beforeEach(async () => {
  await Promise.all([ExpenseGroup.deleteMany(), GroupExpense.deleteMany()]);
  vi.stubEnv("ABLY_API_KEY", "app.keyid:secret");
  vi.stubEnv("ABLY_REST_URL", "http://ably.invalid");
  vi.stubGlobal("fetch", fetchMock);
  // 10:00 in Vietnam
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T03:00:00Z") });
  ownerId = newId();
  asOwner();
  const created = await createGroupAction(input());
  if (!created.success) throw new Error(created.error);
  groupId = created.data!.id;
  const group = await stored();
  token = group.linkToken;
  channelKey = group.channelKey;
  ids = group.members.map((member) => String(member._id));
  forget();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("createGroupAction", () => {
  it("needs a signed-in user", async () => {
    asGuest(DEVICE_B);
    await expect(createGroupAction(input())).rejects.toThrow("UNAUTHORIZED");
    await expect(listGroupsAction()).rejects.toThrow("UNAUTHORIZED");
    await expect(deleteGroupAction({ id: groupId })).rejects.toThrow("UNAUTHORIZED");
  });

  it("cleans the names", async () => {
    const result = await createGroupAction(
      input({ name: "  Huế  ", members: [{ name: " An " }, { name: "Bé   Na" }] }),
    );
    expect(result).toMatchObject({ success: true, data: { id: expect.any(String) } });
    const group = await ExpenseGroup.findOne({ name: "Huế" }).lean();
    expect(group!.members.map((member) => member.name)).toEqual(["An", "Bé Na"]);
  });

  it("keeps the limits and answers in Vietnamese", async () => {
    const people = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ name: `P${index}` }));
    const cases: [unknown, string][] = [
      [null, "Dữ liệu không hợp lệ"],
      [input({ name: "   " }), "Nhập tên nhóm"],
      [input({ name: "x".repeat(61) }), "Tên nhóm tối đa 60 ký tự"],
      [input({ members: people(1) }), "Nhóm cần từ 2 đến 20 người"],
      [input({ members: people(21) }), "Nhóm cần từ 2 đến 20 người"],
      [input({ members: [{ name: "An" }, { name: "  " }] }), "Nhập tên từng người"],
      [input({ members: [{ name: "An" }, { name: "x".repeat(31) }] }), "Tên tối đa 30 ký tự"],
      [input({ members: [{ name: "Lan  Anh" }, { name: "lan anh" }] }), "Tên trong nhóm không được trùng"],
      [input({ members: [{ name: "An" }, "Bình"] }), "Dữ liệu không hợp lệ"],
      [input({ fundEnabled: "yes" }), "Dữ liệu không hợp lệ"],
      [input({ fundEnabled: true, fundPerPerson: 0 }), "Nhập mức góp quỹ lớn hơn 0"],
      [input({ fundPerPerson: -1 }), "Mức góp quỹ không hợp lệ"],
      [input({ fundEnabled: true, fundPerPerson: 1.5 }), "Mức góp quỹ không hợp lệ"],
      [input({ fundEnabled: true, fundPerPerson: 1_000_000_000_000 }), "Mức góp quỹ không hợp lệ"],
      [input({ fundPerPerson: null }), "Mức góp quỹ không hợp lệ"],
    ];
    for (const [value, message] of cases) {
      expect(await createGroupAction(value), message).toEqual(failure(message));
    }
    expect(await ExpenseGroup.countDocuments()).toBe(1);
    expect(await createGroupAction(input({ members: people(20) }))).toMatchObject(done);
  });

  it("stops at 50 groups per user", async () => {
    for (let index = 1; index < 50; index += 1) {
      expect(await createGroupAction(input())).toMatchObject(done);
    }
    expect(await createGroupAction(input())).toEqual(failure("Tối đa 50 nhóm"));
    expect(await ExpenseGroup.countDocuments({ ownerId })).toBe(50);
    state.userId = newId();
    expect(await createGroupAction(input())).toMatchObject(done);
  });
});

describe("listGroupsAction", () => {
  it("lists the user's own groups, newest first, with their rows summed", async () => {
    await addRowAction({ ref: { groupId }, row: row({ amount: 90_000 }) });
    // A wrong row counts too: the total is what was typed.
    await addRowAction({ ref: { groupId }, row: row({ amount: 10_000, payer: null }) });
    vi.setSystemTime(new Date("2026-12-31T04:00:00Z"));
    const second = await createGroupAction(input({ name: "Huế" }));
    const aggregate = vi.spyOn(GroupExpense, "aggregate");
    const result = await listGroupsAction();
    expect(aggregate).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      success: true,
      data: [
        {
          id: second.success && second.data!.id,
          name: "Huế",
          memberNames: ["An", "Bình", "Chi"],
          rowCount: 0,
          total: 0,
        },
        { id: groupId, name: "Đà Lạt", memberNames: ["An", "Bình", "Chi"], rowCount: 2, total: 100_000 },
      ],
    });
    state.userId = newId();
    expect(await listGroupsAction()).toEqual({ success: true, data: [] });
  });
});

describe("updateGroupAction", () => {
  it("saves and announces the new version", async () => {
    expect(await updateGroupAction(updateInput({ name: "Huế" }))).toEqual(done);
    expect((await stored()).name).toBe("Huế");
    expect(await announced()).toEqual([{ channel: `group:${channelKey}`, version: 1 }]);
  });

  it("says why it refuses, and announces nothing", async () => {
    await addRowAction({ ref: { groupId }, row: row({ payer: ids[1] }) });
    forget();
    const without = updateInput();
    without.members.splice(1, 1);
    expect(await updateGroupAction(without)).toEqual(
      failure("Chưa bớt được Bình: còn 1 dòng chi liên quan"),
    );
    expect(await updateGroupAction(updateInput({ settingsVersion: 3 }))).toEqual(
      failure("Nhóm vừa được sửa ở máy khác, hãy kiểm tra lại"),
    );
    expect(await updateGroupAction(updateInput({ fundEnabled: true, fundPerPerson: 1000 }))).toEqual(done);
    await addRowAction({ ref: { groupId }, row: row({ payer: "fund" }) });
    forget();
    expect(await updateGroupAction(updateInput({ settingsVersion: 1 }))).toEqual(
      failure("Còn 1 dòng chi từ quỹ, hãy đổi người chi trước"),
    );
    expect(await updateGroupAction(updateInput({ id: "nope" }))).toEqual(invalid);
    expect(await updateGroupAction(updateInput({ settingsVersion: "0" }))).toEqual(invalid);
    state.userId = newId();
    expect(await updateGroupAction(updateInput())).toEqual(missing);
    expect(await announced()).toEqual([]);
  });
});

describe("setGroupModeAction, releaseMemberAction", () => {
  it("changes the mode and announces it", async () => {
    expect(await setGroupModeAction({ id: groupId, mode: "read" })).toEqual(done);
    expect((await stored()).mode).toBe("read");
    expect(await announced()).toEqual([{ channel: `group:${channelKey}`, version: 1 }]);
    expect(await setGroupModeAction({ id: groupId, mode: "write" })).toEqual(invalid);
    state.userId = newId();
    expect(await setGroupModeAction({ id: groupId, mode: "edit" })).toEqual(missing);
  });

  it("frees a name and announces it", async () => {
    await claim(DEVICE_B, 1);
    asOwner();
    forget();
    expect(await releaseMemberAction({ id: groupId, memberId: ids[1] })).toEqual(done);
    expect((await stored()).members[1].deviceHash).toBeNull();
    expect(await announced()).toEqual([{ channel: `group:${channelKey}`, version: 2 }]);
    expect(await releaseMemberAction({ id: groupId, memberId: ids[0] })).toEqual(invalid);
    expect(await releaseMemberAction({ id: groupId, memberId: {} })).toEqual(invalid);
    state.userId = newId();
    expect(await releaseMemberAction({ id: groupId, memberId: ids[1] })).toEqual(missing);
  });
});

describe("rotateGroupLinkAction, deleteGroupAction", () => {
  it("tells the old channel about the new link, with a newer version", async () => {
    await addRowAction({ ref: { groupId }, row: row() });
    forget();
    expect(await rotateGroupLinkAction({ id: groupId })).toEqual(done);
    const after = await stored();
    expect(after.channelKey).not.toBe(channelKey);
    expect(await announced()).toEqual([{ channel: `group:${channelKey}`, version: 2 }]);
    expect(after.version).toBe(2);
    state.userId = newId();
    expect(await rotateGroupLinkAction({ id: groupId })).toEqual(missing);
  });

  it("tells the channel of a deleted group, with a newer version", async () => {
    await addRowAction({ ref: { groupId }, row: row() });
    forget();
    state.userId = newId();
    expect(await deleteGroupAction({ id: groupId })).toEqual(missing);
    asOwner();
    expect(await deleteGroupAction({ id: groupId })).toEqual(done);
    expect(await ExpenseGroup.countDocuments()).toBe(0);
    expect(await GroupExpense.countDocuments()).toBe(0);
    expect(await announced()).toEqual([{ channel: `group:${channelKey}`, version: 2 }]);
  });
});

describe("getGroupViewAction", () => {
  it("gives the owner the sheet with the link, by id and by link", async () => {
    const later = row({ id: "f".repeat(24), what: "Sau" });
    const earlier = row({ id: "1".repeat(24), what: "Trước", shares: { [ids[1]]: 0 } });
    await addRowAction({ ref: { groupId }, row: later });
    await addRowAction({ ref: { groupId }, row: earlier });
    for (const ref of [{ groupId }, link()]) {
      expect(await sheet(ref)).toEqual({
        id: groupId,
        name: "Đà Lạt",
        mode: "edit",
        version: 2,
        settingsVersion: 0,
        role: "owner",
        memberId: ids[0],
        members: [
          { id: ids[0], name: "An", joinedAt: "2026-12-31T03:00:00.000Z", claimed: true },
          { id: ids[1], name: "Bình", joinedAt: null, claimed: false },
          { id: ids[2], name: "Chi", joinedAt: null, claimed: false },
        ],
        fundEnabled: false,
        fundPerPerson: 0,
        rows: [earlier, later],
        today: "2026-12-31",
        linkPath: `/nhom/${token}`,
      });
    }
  });

  it("asks a newcomer to pick a name, and shows nothing else", async () => {
    await claim(DEVICE_B, 1);
    asGuest(DEVICE_C);
    const data = await view();
    expect(data).toEqual({
      state: "pick",
      name: "Đà Lạt",
      members: [
        { id: ids[0], name: "An", claimed: true },
        { id: ids[1], name: "Bình", claimed: true },
        { id: ids[2], name: "Chi", claimed: false },
      ],
    });
    expectNoSecrets(data);
  });

  it("tells the one too many that the group is full", async () => {
    await claim(DEVICE_B, 1);
    await claim(DEVICE_C, 2);
    asGuest();
    const data = await view();
    expect(data).toEqual({ state: "full", name: "Đà Lạt", memberCount: 3 });
    expectNoSecrets(data);
  });

  it("gives an editor and a reader the sheet without the link", async () => {
    await claim(DEVICE_B, 1);
    asGuest(DEVICE_B);
    const editor = await sheet();
    expect(editor).toMatchObject({ role: "editor", memberId: ids[1] });
    expect(editor).not.toHaveProperty("linkPath");
    expect(editor.members.map((member) => member.joinedAt)).toEqual([null, null, null]);
    expect(editor.members.map((member) => member.claimed)).toEqual([true, true, false]);
    expectNoSecrets(editor);

    asOwner();
    await setGroupModeAction({ id: groupId, mode: "read" });
    for (const device of [DEVICE_B, undefined]) {
      asGuest(device);
      const reader = await sheet();
      expect(reader).toMatchObject({ role: "reader", memberId: null, mode: "read" });
      expect(reader).not.toHaveProperty("linkPath");
      expect(reader.members.map((member) => member.joinedAt)).toEqual([null, null, null]);
      expectNoSecrets(reader);
    }
    expect(state.cookies.size).toBe(0);
  });

  it("is gone for a dead link and for someone else's group id", async () => {
    asGuest();
    expect(await view({ token: "x".repeat(22) })).toEqual({ state: "gone" });
    asGuest(undefined, newId());
    expect(await view({ groupId })).toEqual({ state: "gone" });
    expect(await view({ groupId: newId() })).toEqual({ state: "gone" });
  });

  it("asks a signed-out visitor of an id to sign in, whether the group exists or not", async () => {
    for (const device of [undefined, DEVICE_B]) {
      asGuest(device);
      for (const id of [groupId, newId()]) {
        expect(await view({ groupId: id })).toEqual({ state: "signedOut" });
      }
    }
  });

  it("is gone for a malformed link, whoever asks", async () => {
    for (const who of [asOwner, () => asGuest(DEVICE_B)]) {
      who();
      for (const token of ["", "x".repeat(65), { $ne: null }, 1, null]) {
        expect(await view({ token } as GroupRef), JSON.stringify(token)).toEqual({ state: "gone" });
      }
    }
  });

  it("refuses a ref that is not one of the two", async () => {
    const refs: unknown[] = [
      null,
      {},
      { groupId: "nope" },
      { groupId: { $ne: null } },
      { groupId, token },
    ];
    for (const ref of refs) {
      expect(await getGroupViewAction(ref as GroupRef), JSON.stringify(ref)).toEqual(invalid);
    }
  });

  it("links the account to the device's name before answering", async () => {
    await claim(DEVICE_B, 1);
    await claim(DEVICE_C, 2);
    const account = newId();
    asGuest(DEVICE_B, account);
    expect(await sheet()).toMatchObject({ role: "editor", memberId: ids[1], version: 3 });
    expect(String((await stored()).members[1].userId)).toBe(account);
    // Another computer of the same account is let in.
    asGuest(undefined, account);
    expect(await sheet()).toMatchObject({ role: "editor", memberId: ids[1] });
    expect(state.cookieCalls.map((call) => call.value)).toEqual([DEVICE_B, DEVICE_C]);
  });

  it("never sets a cookie", async () => {
    asGuest();
    await view();
    await view({ token: "x".repeat(22) });
    expect(state.cookieCalls).toEqual([]);
  });

  it("answers an unexpected error in Vietnamese and logs no ref", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(ExpenseGroup, "findOne").mockImplementation(() => {
      throw new Error(`boom ${token}`);
    });
    expect(await getGroupViewAction(link())).toEqual(failure("Có lỗi xảy ra, hãy thử lại"));
    expect(JSON.stringify(log.mock.calls)).not.toContain(token);
  });
});

describe("findOwnGroupId", () => {
  it("knows only the owner of a live link", async () => {
    expect(await findOwnGroupId(token, ownerId)).toBe(groupId);
    expect(await findOwnGroupId(token, newId())).toBeNull();
    expect(await findOwnGroupId("x".repeat(22), ownerId)).toBeNull();
    expect(await findOwnGroupId("", ownerId)).toBeNull();
  });

  it("lets the page open when the database fails, and logs no link", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(ExpenseGroup, "findOne").mockImplementation(() => {
      throw new Error(`boom ${token}`);
    });
    expect(await findOwnGroupId(token, ownerId)).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain(token);
  });
});

describe("claimMemberAction", () => {
  const cookie = () => state.cookieCalls as CookieCall[];

  it("sets the device cookie and stores only its hash", async () => {
    asGuest();
    expect(await claimMemberAction({ token, memberId: ids[1] })).toEqual(done);
    expect(cookie()).toHaveLength(1);
    const [{ name, value, options }] = cookie();
    expect(name).toBe("group_device");
    expect(value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(options).toEqual({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: false,
      maxAge: 400 * 24 * 60 * 60,
    });
    expect((await stored()).members[1].deviceHash).toBe(sha(value));
    expect(await announced()).toEqual([{ channel: `group:${channelKey}`, version: 1 }]);
  });

  it("marks the cookie secure in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    asGuest();
    await claimMemberAction({ token, memberId: ids[1] });
    expect(cookie()[0].options).toMatchObject({ secure: true });
  });

  it("reuses a well-formed cookie and replaces a malformed one", async () => {
    await claim(DEVICE_B, 1);
    expect(cookie()[0].value).toBe(DEVICE_B);
    forget();
    asGuest("short");
    expect(await claimMemberAction({ token, memberId: ids[2] })).toEqual(done);
    expect(cookie()[0].value).not.toBe("short");
    expect((await stored()).members[2].deviceHash).toBe(sha(cookie()[0].value));
  });

  it("lets the same device in again when the answer got lost", async () => {
    // Without realtime too: asking for its permit gives the device a cookie.
    vi.stubEnv("ABLY_API_KEY", "");
    asGuest();
    await getRealtimeGrantAction(link());
    const before = new Map(state.cookies);
    expect(await claimMemberAction({ token, memberId: ids[1] })).toEqual(done);
    state.cookies = before;
    expect(await claimMemberAction({ token, memberId: ids[1] })).toEqual(done);
    expect(await view()).toMatchObject({ state: "sheet", sheet: { memberId: ids[1] } });
  });

  it("sets no cookie and announces nothing when it fails", async () => {
    await claim(DEVICE_B, 1);
    forget();
    asGuest();
    expect(await claimMemberAction({ token, memberId: ids[1] })).toEqual(
      failure("Tên này vừa có người chọn"),
    );
    expect(await claimMemberAction({ token: "x".repeat(22), memberId: ids[2] })).toEqual(missing);
    expect(await claimMemberAction({ token, memberId: newId() })).toEqual(missing);
    for (const value of [null, {}, { token, memberId: 1 }, { token: { $ne: 1 }, memberId: ids[2] }]) {
      expect(await claimMemberAction(value as never)).toEqual(invalid);
    }
    asOwner();
    await setGroupModeAction({ id: groupId, mode: "read" });
    forget();
    asGuest();
    expect(await claimMemberAction({ token, memberId: ids[2] })).toEqual(
      failure("Nhóm đang ở chế độ Người đọc"),
    );
    expect(cookie()).toEqual([]);
    expect(await announced()).toEqual([]);
  });
});

describe("row actions", () => {
  beforeEach(async () => {
    await claim(DEVICE_B, 1);
    asGuest(DEVICE_B);
    forget();
  });

  it("adds, edits and deletes a row, announcing each version", async () => {
    const added = row();
    expect(await addRowAction({ ref: link(), row: added })).toEqual(written(2));
    // Sent again after a lost answer: nothing is written, the version is the current one.
    expect(await addRowAction({ ref: link(), row: added })).toEqual(written(2));
    const change: CellChange = { field: "share", memberId: ids[2], value: 0 };
    expect(await setCellAction({ ref: link(), rowId: added.id, change })).toEqual(written(3));
    expect((await rows())[0].shares).toEqual({ [ids[2]]: 0 });
    expect(
      await setCellAction({ ref: link(), rowId: added.id, change: { ...change, value: null } }),
    ).toEqual(written(4));
    expect((await rows())[0].shares).toEqual({});
    expect(await deleteRowAction({ ref: link(), rowId: added.id })).toEqual(written(5));
    expect(await rows()).toEqual([]);
    expect(await announced()).toEqual(
      [2, 2, 3, 4, 5].map((version) => ({ channel: `group:${channelKey}`, version })),
    );
  });

  it("takes a date in the future and trims the text", async () => {
    const added = row({ date: "2027-03-01", what: "  Vé  ", payer: null, amount: 0 });
    expect(await addRowAction({ ref: link(), row: added })).toMatchObject(done);
    expect((await rows())[0]).toMatchObject({ date: "2027-03-01", what: "Vé" });
  });

  it("refuses values of the wrong shape and writes nothing", async () => {
    const added = row();
    await addRowAction({ ref: link(), row: added });
    const before = await rows();
    const version = (await stored()).version;
    forget();

    const tooMany = Object.fromEntries(Array.from({ length: 21 }, () => [newId(), 1]));
    const badRows: Record<string, unknown>[] = [
      { id: "nope" },
      { id: { $ne: null } },
      { date: "2026-02-30" },
      { date: "31/12/2026" },
      { payer: "somebody" },
      { what: "x".repeat(201) },
      { what: 1 },
      { amount: -1 },
      { amount: 1.5 },
      { amount: "90000" },
      { amount: null },
      { amount: 1_000_000_000_000 },
      { shares: null },
      { shares: [1] },
      { shares: { abc: 1 } },
      { shares: { constructor: 1 } },
      { shares: JSON.parse('{"__proto__": 1}') },
      { shares: { [ids[1]]: -1 } },
      { shares: { [ids[1]]: 1.5 } },
      { shares: tooMany },
    ];
    for (const extra of badRows) {
      expect(
        await addRowAction({ ref: link(), row: row(extra) }),
        JSON.stringify(extra),
      ).toEqual(invalid);
    }

    const badChanges: unknown[] = [
      null,
      { field: "groupId", value: newId() },
      { field: "date", value: "2026-02-30" },
      { field: "what", value: null },
      { field: "payer", value: { $ne: null } },
      { field: "amount", value: -5 },
      { field: "amount", value: 2.5 },
      { field: "share", memberId: "a.b", value: 1 },
      { field: "share", memberId: ids[1] },
      { field: "share", memberId: ids[1], value: -1 },
    ];
    for (const change of badChanges) {
      expect(
        await setCellAction({ ref: link(), rowId: added.id, change: change as CellChange }),
        JSON.stringify(change),
      ).toEqual(invalid);
    }
    const objectRowId = { $ne: null } as unknown as string;
    const change: CellChange = { field: "amount", value: 1 };
    expect(await setCellAction({ ref: link(), rowId: objectRowId, change })).toEqual(invalid);
    expect(await deleteRowAction({ ref: link(), rowId: objectRowId })).toEqual(invalid);
    expect(await deleteRowAction(null as never)).toEqual(invalid);

    expect(await rows()).toEqual(before);
    expect((await stored()).version).toBe(version);
    expect(await announced()).toEqual([]);
  });

  it("maps what the sheet refuses to Vietnamese", async () => {
    const change: CellChange = { field: "amount", value: 1 };
    expect(await setCellAction({ ref: link(), rowId: newId(), change })).toEqual(gone);
    expect(await deleteRowAction({ ref: link(), rowId: newId() })).toEqual(gone);
    expect(await addRowAction({ ref: link(), row: row({ payer: newId() }) })).toEqual(invalid);
    expect(await addRowAction({ ref: link(), row: row({ payer: "fund" }) })).toEqual(invalid);
    await GroupExpense.insertMany(
      Array.from({ length: 500 }, () => ({ groupId, date: "2026-12-31" })),
    );
    expect(await addRowAction({ ref: link(), row: row() })).toEqual(
      failure("Tối đa 500 dòng mỗi nhóm"),
    );
    expect(await announced()).toEqual([]);
  });

  it("does not take the role or identity from the input", async () => {
    const change: CellChange = { field: "what", value: "x" };
    asGuest(DEVICE_C);
    const claims = { role: "owner", userId: ownerId, memberId: ids[0], deviceHash: sha(DEVICE_B) };
    expect(
      await addRowAction({ ref: link(), row: row(), ...claims } as never),
    ).toEqual(denied);
    expect(
      await setCellAction({ ref: { ...link(), ...claims }, rowId: newId(), change } as never),
    ).toEqual(invalid);
    // Signed out: an id says nothing about the group.
    for (const id of [groupId, newId()]) {
      const ref = { groupId: id };
      expect(await addRowAction({ ref, row: row() })).toEqual(signedOut);
      expect(await setCellAction({ ref, rowId: newId(), change })).toEqual(signedOut);
      expect(await deleteRowAction({ ref, rowId: newId() })).toEqual(signedOut);
    }
    asGuest(DEVICE_C, newId());
    expect(await addRowAction({ ref: { groupId }, row: row() })).toEqual(missing);
    expect(await rows()).toEqual([]);
  });

  it("denies a reader and reports a dead link as no group", async () => {
    asOwner();
    await setGroupModeAction({ id: groupId, mode: "read" });
    asGuest(DEVICE_B);
    forget();
    expect(await addRowAction({ ref: link(), row: row() })).toEqual(denied);
    expect(await deleteRowAction({ ref: link(), rowId: newId() })).toEqual(denied);
    expect(await addRowAction({ ref: { token: "x".repeat(22) }, row: row() })).toEqual(missing);
    expect(await announced()).toEqual([]);
  });

  it("succeeds when the announcement fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await addRowAction({ ref: link(), row: row() })).toMatchObject(done);
    await announced();
    expect(await rows()).toHaveLength(1);
  });

  it("answers an unexpected error in Vietnamese", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(GroupExpense, "countDocuments").mockImplementation(() => {
      throw new Error("boom");
    });
    expect(await addRowAction({ ref: link(), row: row() })).toEqual(
      failure("Có lỗi xảy ra, hãy thử lại"),
    );
  });
});

describe("getRealtimeGrantAction", () => {
  async function grant(ref: GroupRef = link()) {
    const result = await getRealtimeGrantAction(ref);
    if (!result.success || !result.data) throw new Error("no grant");
    const claims = JSON.parse(
      Buffer.from(result.data.token.split(".")[1], "base64url").toString("utf8"),
    );
    expect(claims["x-ably-clientId"]).toBe(result.data.clientId);
    const capability = JSON.parse(claims["x-ably-capability"]);
    expect(Object.keys(capability)).toEqual([result.data.channel]);
    return { ...result.data, capability: capability[result.data.channel] };
  }

  it("lets the owner and an editor be present under their member id", async () => {
    expect(await grant({ groupId })).toMatchObject({
      channel: `group:${channelKey}`,
      clientId: `m-${ids[0]}`,
      capability: ["subscribe", "presence"],
    });
    await claim(DEVICE_B, 1);
    forget();
    asGuest(DEVICE_B);
    expect(await grant()).toMatchObject({
      clientId: `m-${ids[1]}`,
      capability: ["subscribe", "presence"],
    });
    expect(state.cookieCalls).toEqual([]);
  });

  it("lets the others be present as guests, under their device", async () => {
    await claim(DEVICE_B, 1);
    forget();
    // unnamed, without a cookie yet
    asGuest();
    const unnamed = await grant();
    expect(state.cookieCalls).toHaveLength(1);
    const device = state.cookieCalls[0].value;
    expect(state.cookieCalls[0].options).toMatchObject({ httpOnly: true, sameSite: "lax" });
    expect(unnamed).toMatchObject({
      clientId: `d-${sha(device).slice(0, 16)}`,
      capability: ["subscribe", "presence"],
    });
    // The next grant of the same device keeps the id.
    forget();
    expect((await grant()).clientId).toBe(unnamed.clientId);
    expect(state.cookieCalls).toEqual([]);

    await claim(DEVICE_C, 2);
    asGuest(DEVICE_B.replace("b", "d"));
    expect((await grant()).clientId).toMatch(/^d-[0-9a-f]{16}$/); // full
    asOwner();
    await setGroupModeAction({ id: groupId, mode: "read" });
    asGuest(DEVICE_B);
    expect(await grant()).toMatchObject({
      clientId: `d-${sha(DEVICE_B).slice(0, 16)}`,
      capability: ["subscribe", "presence"],
    });
  });

  it("refuses a dead link and a bad ref", async () => {
    asGuest();
    expect(await getRealtimeGrantAction({ token: "x".repeat(22) })).toEqual(missing);
    expect(await getRealtimeGrantAction({ groupId })).toEqual(missing);
    expect(await getRealtimeGrantAction({} as GroupRef)).toEqual(invalid);
    expect(state.cookieCalls).toEqual([]);
  });

  it("is null when realtime is not configured", async () => {
    vi.stubEnv("ABLY_API_KEY", "");
    asGuest();
    expect(await getRealtimeGrantAction(link())).toEqual({ success: true, data: null });
    // The device is known from here on, before it picks a name.
    expect(state.cookieCalls).toHaveLength(1);
    expect(state.cookieCalls[0].options).toMatchObject({ httpOnly: true, sameSite: "lax" });
    forget();
    expect(await getRealtimeGrantAction(link())).toEqual({ success: true, data: null });
    asOwner();
    expect(await getRealtimeGrantAction({ groupId })).toEqual({ success: true, data: null });
    expect(state.cookieCalls).toEqual([]);
    expect(await getRealtimeGrantAction({ token: "x".repeat(22) })).toEqual(missing);
  });
});
