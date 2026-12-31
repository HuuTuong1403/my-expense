import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resolveGroupAccess, writeFilter, type GroupRef, type Visitor } from "@/lib/group-access";
import {
  claimMember,
  createGroup,
  deleteGroup,
  linkAccount,
  releaseMember,
  rotateLink,
  setMode,
  updateGroup,
  type GroupInput,
} from "@/lib/group-members";
import { ExpenseGroup } from "@/models/expense-group";
import { GroupExpense } from "@/models/group-expense";
import { startDb, stopDb } from "./setup";

beforeAll(startDb);
afterAll(stopDb);

const newId = () => String(new mongoose.Types.ObjectId());

let ownerId: string;
let groupId: string;
let token: string;
/** Member ids in column order: An (owner), Bình, Chi. */
let ids: string[];

const signedOut = (deviceHash: string | null): Visitor => ({ userId: null, deviceHash });
const signedIn = (userId: string, deviceHash: string | null = null): Visitor => ({
  userId,
  deviceHash,
});
const nobody = signedOut(null);
const owner = () => signedIn(ownerId);
const link = (): GroupRef => ({ token });

const input = (extra: Partial<GroupInput> = {}): GroupInput => ({
  name: "Đà Lạt",
  members: [{ name: "An" }, { name: "Bình" }, { name: "Chi" }],
  fundEnabled: false,
  fundPerPerson: 0,
  ...extra,
});

/** The current members as the edit form would send them back. */
const form = (extra: Partial<GroupInput> = {}): GroupInput =>
  input({
    members: [
      { id: ids[0], name: "An" },
      { id: ids[1], name: "Bình" },
      { id: ids[2], name: "Chi" },
    ],
    ...extra,
  });

const stored = async () => (await ExpenseGroup.findById(groupId).lean())!;
const member = async (index: number) => (await stored()).members[index];
const role = async (ref: GroupRef, visitor: Visitor) =>
  (await resolveGroupAccess(ref, visitor))?.role ?? null;

async function addRow(extra: Record<string, unknown> = {}) {
  await GroupExpense.create({
    groupId,
    date: "2026-12-31",
    payer: null,
    what: "Ăn tối",
    amount: 90_000,
    ...extra,
  });
}

async function canWrite(ref: GroupRef, visitor: Visitor): Promise<boolean> {
  const filter = writeFilter(ref, visitor);
  return filter !== null && (await ExpenseGroup.exists(filter)) !== null;
}

beforeEach(async () => {
  ownerId = newId();
  groupId = await createGroup(ownerId, input());
  const group = await stored();
  token = group.linkToken;
  ids = group.members.map((item) => String(item._id));
});

describe("createGroup", () => {
  it("gives the first name to the owner and makes a link", async () => {
    const group = await stored();
    expect(String(group.ownerId)).toBe(ownerId);
    expect(group.name).toBe("Đà Lạt");
    expect(group.mode).toBe("edit");
    expect(group.linkToken).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(group.channelKey).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(group.channelKey).not.toBe(group.linkToken);
    expect(group.version).toBe(0);
    expect(group.settingsVersion).toBe(0);
    expect(group.members.map((item) => item.name)).toEqual(["An", "Bình", "Chi"]);
    expect(String(group.members[0].userId)).toBe(ownerId);
    expect(group.members[0].joinedAt).toBeInstanceOf(Date);
    expect(group.members[1]).toMatchObject({ userId: null, deviceHash: null, joinedAt: null });
  });

  it("keeps the limits of the schema", async () => {
    await expect(createGroup(ownerId, input({ members: [{ name: "An" }] }))).rejects.toThrow();
    const crowd = Array.from({ length: 21 }, (_, index) => ({ name: `P${index}` }));
    await expect(createGroup(ownerId, input({ members: crowd }))).rejects.toThrow();
    await expect(createGroup(ownerId, input({ name: "x".repeat(61) }))).rejects.toThrow();
    await expect(createGroup(ownerId, input({ fundPerPerson: 1.5 }))).rejects.toThrow();
  });

  it("keeps the typed cells of a row as a plain map", async () => {
    await addRow();
    await addRow({ shares: { [ids[1]]: 0 } });
    const rows = await GroupExpense.find({ groupId }).sort({ _id: 1 }).lean();
    expect(rows.map((row) => row.shares)).toEqual([{}, { [ids[1]]: 0 }]);
    await expect(addRow({ shares: { [ids[1]]: -1 } })).rejects.toThrow();
    await expect(addRow({ amount: 0.5 })).rejects.toThrow();
  });
});

describe("resolveGroupAccess", () => {
  it("knows the owner by group id and by link, in both modes", async () => {
    for (const mode of ["edit", "read"] as const) {
      await setMode(ownerId, groupId, mode);
      for (const ref of [{ groupId }, link()]) {
        const access = await resolveGroupAccess(ref, owner());
        expect(access).toMatchObject({ role: "owner", memberId: ids[0] });
        expect(String(access!.group._id)).toBe(groupId);
      }
    }
  });

  it("gives a group id to nobody but the owner", async () => {
    await claimMember(token, ids[1], signedIn(newId(), "dev-b"));
    const holder = (await member(1)).userId;
    expect(await resolveGroupAccess({ groupId }, signedIn(String(holder), "dev-b"))).toBeNull();
    expect(await resolveGroupAccess({ groupId }, signedIn(newId()))).toBeNull();
    expect(await resolveGroupAccess({ groupId }, signedOut("dev-b"))).toBeNull();
    expect(await resolveGroupAccess({ groupId: "nope" }, owner())).toBeNull();
  });

  it("returns null for an unknown or unusable link", async () => {
    expect(await resolveGroupAccess({ token: "x".repeat(22) }, owner())).toBeNull();
    expect(await resolveGroupAccess({ token: "" }, owner())).toBeNull();
    const injected = { token: { $ne: null } } as unknown as GroupRef;
    expect(await resolveGroupAccess(injected, owner())).toBeNull();
    expect(writeFilter(injected, owner())).toBeNull();
  });

  it("is unnamed, then editor, then full", async () => {
    expect(await role(link(), signedOut("dev-b"))).toBe("unnamed");
    expect(await role(link(), nobody)).toBe("unnamed");
    await claimMember(token, ids[1], signedOut("dev-b"));
    const access = await resolveGroupAccess(link(), signedOut("dev-b"));
    expect(access).toMatchObject({ role: "editor", memberId: ids[1] });
    await claimMember(token, ids[2], signedOut("dev-c"));
    expect(await role(link(), signedOut("dev-d"))).toBe("full");
    expect(await role(link(), nobody)).toBe("full");
    expect((await resolveGroupAccess(link(), nobody))!.memberId).toBeNull();
  });

  it("makes everybody but the owner a reader in read mode", async () => {
    await claimMember(token, ids[1], signedOut("dev-b"));
    await setMode(ownerId, groupId, "read");
    for (const visitor of [signedOut("dev-b"), signedOut("dev-d"), nobody]) {
      const access = await resolveGroupAccess(link(), visitor);
      expect(access).toMatchObject({ role: "reader", memberId: null });
    }
    expect(await role(link(), owner())).toBe("owner");
  });
});

describe("writeFilter", () => {
  it("is null without an identity that could match", () => {
    expect(writeFilter({ groupId }, nobody)).toBeNull();
    expect(writeFilter({ groupId }, signedOut("dev-b"))).toBeNull();
    expect(writeFilter({ groupId: "nope" }, owner())).toBeNull();
    expect(writeFilter({ groupId }, signedIn("nope"))).toBeNull();
    expect(writeFilter(link(), nobody)).toBeNull();
    expect(writeFilter(link(), signedOut(""))).toBeNull();
    expect(writeFilter({ token: "" }, owner())).toBeNull();
  });

  it("matches exactly when the visitor is the owner or an editor", async () => {
    const account = newId();
    await claimMember(token, ids[1], signedIn(account, "dev-b"));
    await claimMember(token, ids[2], signedOut("dev-c"));
    const visitors = [
      owner(),
      nobody,
      signedOut("dev-b"),
      signedOut("dev-c"),
      signedOut("dev-d"),
      signedIn(account),
      signedIn(account, "dev-z"),
      signedIn(newId(), "dev-b"),
      signedIn(newId(), "dev-c"),
      signedIn(newId()),
    ];
    for (const mode of ["edit", "read"] as const) {
      await setMode(ownerId, groupId, mode);
      for (const visitor of visitors) {
        const expected = ["owner", "editor"].includes((await role(link(), visitor))!);
        expect(await canWrite(link(), visitor), `${mode} ${JSON.stringify(visitor)}`).toBe(expected);
      }
    }
    expect(await canWrite({ groupId }, owner())).toBe(true);
    expect(await canWrite({ groupId }, signedIn(account))).toBe(false);
  });
});

describe("claimMember", () => {
  it("stores both identities and the time, and bumps the version", async () => {
    const account = newId();
    expect(await claimMember(token, ids[1], signedIn(account, "dev-b"))).toBe("ok");
    const claimed = await member(1);
    expect(String(claimed.userId)).toBe(account);
    expect(claimed.deviceHash).toBe("dev-b");
    expect(claimed.joinedAt).toBeInstanceOf(Date);
    expect((await stored()).version).toBe(1);
  });

  it("gives a name to only one of two visitors at once", async () => {
    const results = await Promise.all([
      claimMember(token, ids[1], signedOut("dev-b")),
      claimMember(token, ids[1], signedOut("dev-c")),
    ]);
    expect(results.sort()).toEqual(["ok", "taken"]);
    expect((await stored()).version).toBe(1);
  });

  it("keeps the first name of a device that picks another", async () => {
    await claimMember(token, ids[1], signedOut("dev-b"));
    expect(await claimMember(token, ids[2], signedOut("dev-b"))).toBe("ok");
    expect((await member(2)).deviceHash).toBeNull();
    expect((await stored()).version).toBe(1);
  });

  it("ends with exactly one name when one visitor picks two at once", async () => {
    for (const visitor of [signedOut("dev-b"), signedIn(newId(), "dev-c")]) {
      await releaseMember(ownerId, groupId, ids[1]);
      await releaseMember(ownerId, groupId, ids[2]);
      const results = await Promise.all([
        claimMember(token, ids[1], visitor),
        claimMember(token, ids[2], visitor),
      ]);
      expect(results).toEqual(["ok", "ok"]);
      const held = (await stored()).members.filter((item) => item.deviceHash === visitor.deviceHash);
      expect(held).toHaveLength(1);
    }
  });

  it("does not let a second account on a shared computer take over a name", async () => {
    const first = newId();
    const second = newId();
    await claimMember(token, ids[1], signedIn(first, "shared"));
    expect(await role(link(), signedIn(second, "shared"))).toBe("unnamed");
    expect(await canWrite(link(), signedIn(second, "shared"))).toBe(false);
    // Signed out, or the same account, the computer still knows the name.
    expect(await role(link(), signedOut("shared"))).toBe("editor");
    expect(await role(link(), signedIn(first, "shared"))).toBe("editor");

    expect(await claimMember(token, ids[2], signedIn(second, "shared"))).toBe("ok");
    expect(String((await member(1)).userId)).toBe(first);
    expect(String((await member(2)).userId)).toBe(second);
    const access = await resolveGroupAccess(link(), signedIn(second, "shared"));
    expect(access!.memberId).toBe(ids[2]);
  });

  it("is closed in read mode", async () => {
    await setMode(ownerId, groupId, "read");
    expect(await claimMember(token, ids[1], signedOut("dev-b"))).toBe("closed");
    expect((await member(1)).deviceHash).toBeNull();
  });

  it("is missing for an unknown link, member or visitor", async () => {
    expect(await claimMember("x".repeat(22), ids[1], signedOut("dev-b"))).toBe("missing");
    expect(await claimMember(token, newId(), signedOut("dev-b"))).toBe("missing");
    expect(await claimMember(token, "nope", signedOut("dev-b"))).toBe("missing");
    expect(await claimMember(token, ids[1], nobody)).toBe("missing");
    expect((await stored()).version).toBe(0);
  });

  it("leaves the owner on the first name", async () => {
    expect(await claimMember(token, ids[1], signedIn(ownerId, "dev-a"))).toBe("ok");
    expect((await member(1)).userId).toBeNull();
  });

  it("lets the same account edit from another computer", async () => {
    const account = newId();
    await claimMember(token, ids[1], signedIn(account, "dev-b"));
    const access = await resolveGroupAccess(link(), signedIn(account, "dev-other"));
    expect(access).toMatchObject({ role: "editor", memberId: ids[1] });
  });
});

describe("linkAccount", () => {
  it("adds the account to the name held by the device", async () => {
    const account = newId();
    await claimMember(token, ids[1], signedOut("dev-b"));
    await linkAccount(groupId, signedIn(account, "dev-b"));
    expect(String((await member(1)).userId)).toBe(account);
    expect((await stored()).version).toBe(2);
    await linkAccount(groupId, signedIn(account, "dev-b"));
    expect((await stored()).version).toBe(2);
  });

  it("does nothing when the account already has another name", async () => {
    const account = newId();
    await claimMember(token, ids[1], signedIn(account, "dev-b"));
    await claimMember(token, ids[2], signedOut("dev-c"));
    await linkAccount(groupId, signedIn(account, "dev-c"));
    expect((await member(2)).userId).toBeNull();
    expect((await stored()).version).toBe(2);
    const access = await resolveGroupAccess(link(), signedIn(account, "dev-c"));
    expect(access!.memberId).toBe(ids[1]);
  });

  it("never overwrites another account, nor touches free names", async () => {
    const first = newId();
    await claimMember(token, ids[1], signedIn(first, "shared"));
    await linkAccount(groupId, signedIn(newId(), "shared"));
    await linkAccount(groupId, signedIn(ownerId, "shared"));
    await linkAccount(groupId, signedIn(newId(), null));
    await linkAccount(groupId, signedOut("shared"));
    expect(String((await member(1)).userId)).toBe(first);
    expect((await member(2)).userId).toBeNull();
    expect((await stored()).version).toBe(1);
  });
});

describe("releaseMember", () => {
  it("frees a name that can be picked again", async () => {
    const account = newId();
    await claimMember(token, ids[1], signedIn(account, "dev-b"));
    expect(await releaseMember(ownerId, groupId, ids[1])).toBe(true);
    expect(await member(1)).toMatchObject({ userId: null, deviceHash: null, joinedAt: null });
    expect((await stored()).version).toBe(2);
    expect(await role(link(), signedIn(account, "dev-b"))).toBe("unnamed");
    expect(await canWrite(link(), signedIn(account, "dev-b"))).toBe(false);
    expect(await claimMember(token, ids[1], signedIn(account, "dev-b"))).toBe("ok");
  });

  it("refuses the owner, an unknown member and another user", async () => {
    await claimMember(token, ids[1], signedOut("dev-b"));
    expect(await releaseMember(ownerId, groupId, ids[0])).toBe(false);
    expect(await releaseMember(ownerId, groupId, newId())).toBe(false);
    expect(await releaseMember(ownerId, groupId, "nope")).toBe(false);
    expect(await releaseMember(newId(), groupId, ids[1])).toBe(false);
    expect(String((await member(0)).userId)).toBe(ownerId);
    expect((await member(1)).deviceHash).toBe("dev-b");
    expect((await stored()).version).toBe(1);
  });
});

describe("setMode and rotateLink", () => {
  it("changes the mode of the owner's group only", async () => {
    expect(await setMode(newId(), groupId, "read")).toBe(false);
    expect((await stored()).mode).toBe("edit");
    expect(await setMode(ownerId, groupId, "read")).toBe(true);
    expect(await setMode(ownerId, groupId, "read")).toBe(true);
    expect(await stored()).toMatchObject({ mode: "read", version: 1, settingsVersion: 0 });
  });

  it("kills the old link and keeps the names", async () => {
    await claimMember(token, ids[1], signedOut("dev-b"));
    const { channelKey } = await stored();
    expect(await rotateLink(newId(), groupId)).toBeNull();
    expect(await rotateLink(ownerId, groupId)).toEqual({ oldChannelKey: channelKey, version: 2 });
    const after = await stored();
    expect(after.linkToken).not.toBe(token);
    expect(after.channelKey).not.toBe(channelKey);
    expect(after.version).toBe(2);
    expect(await resolveGroupAccess(link(), signedOut("dev-b"))).toBeNull();
    expect(await canWrite(link(), signedOut("dev-b"))).toBe(false);
    const access = await resolveGroupAccess({ token: after.linkToken }, signedOut("dev-b"));
    expect(access).toMatchObject({ role: "editor", memberId: ids[1] });
  });
});

describe("updateGroup", () => {
  it("renames and adds people, keeping ids and who holds them", async () => {
    await claimMember(token, ids[1], signedOut("dev-b"));
    const before = await member(1);
    const result = await updateGroup(ownerId, groupId, 0, {
      name: "Vũng Tàu",
      members: [
        { id: ids[2], name: "Chi" },
        { id: ids[1], name: "Bảo" },
        { name: "Dũng" },
        { id: ids[0], name: "Anh" },
      ],
      fundEnabled: true,
      fundPerPerson: 500_000,
    });
    expect(result).toBe("ok");
    const group = await stored();
    expect(group).toMatchObject({
      name: "Vũng Tàu",
      fundEnabled: true,
      fundPerPerson: 500_000,
      version: 2,
      settingsVersion: 1,
    });
    expect(group.members.map((item) => item.name)).toEqual(["Anh", "Chi", "Bảo", "Dũng"]);
    const kept = group.members.map((item) => String(item._id));
    expect(kept.slice(0, 3)).toEqual([ids[0], ids[2], ids[1]]);
    expect(ids).not.toContain(kept[3]);
    expect(String(group.members[0].userId)).toBe(ownerId);
    expect(group.members[2]).toMatchObject({ deviceHash: "dev-b", joinedAt: before.joinedAt });
    expect(group.members[3]).toMatchObject({ userId: null, deviceHash: null, joinedAt: null });
  });

  it("compares the settings version, not the version", async () => {
    await claimMember(token, ids[1], signedOut("dev-b"));
    expect(await updateGroup(ownerId, groupId, 0, form({ name: "Một" }))).toBe("ok");
    expect(await updateGroup(ownerId, groupId, 0, form({ name: "Hai" }))).toBe("changed");
    expect((await stored()).name).toBe("Một");
  });

  it("is missing for another user or a bad id", async () => {
    expect(await updateGroup(newId(), groupId, 0, form())).toBe("missing");
    expect(await updateGroup(ownerId, "nope", 0, form())).toBe("missing");
  });

  it("refuses to drop the owner or to take an unknown member", async () => {
    const before = await stored();
    const withoutOwner = form({ members: form().members.slice(1) });
    expect(await updateGroup(ownerId, groupId, 0, withoutOwner)).toBe("changed");
    const stranger = form({ members: [...form().members, { id: newId(), name: "Lạ" }] });
    expect(await updateGroup(ownerId, groupId, 0, stranger)).toBe("changed");
    const twice = form({ members: [...form().members, { id: ids[1], name: "Bình 2" }] });
    expect(await updateGroup(ownerId, groupId, 0, twice)).toBe("changed");
    expect(await stored()).toEqual(before);
  });

  it("keeps the limits of the schema and writes nothing", async () => {
    const before = await stored();
    const alone = form({ members: form().members.slice(0, 1) });
    await expect(updateGroup(ownerId, groupId, 0, alone)).rejects.toThrow();
    const long = form({ members: [...form().members, { name: "x".repeat(31) }] });
    await expect(updateGroup(ownerId, groupId, 0, long)).rejects.toThrow();
    expect(await stored()).toEqual(before);
  });

  it("does not lose a name picked while the group is being saved", async () => {
    const [saved, claimed] = await Promise.all([
      updateGroup(ownerId, groupId, 0, form({ name: "Huế" })),
      claimMember(token, ids[1], signedOut("dev-b")),
    ]);
    expect([saved, claimed]).toEqual(["ok", "ok"]);
    expect((await member(1)).deviceHash).toBe("dev-b");
    expect(await stored()).toMatchObject({ name: "Huế", version: 2 });
  });

  it("does not drop a person who paid or has a typed cell, even 0", async () => {
    await addRow({ payer: ids[1] });
    await addRow({ payer: ids[1], shares: { [ids[1]]: 30_000 } });
    await addRow({ shares: { [ids[1]]: 0 } });
    await addRow({ payer: ids[2] });
    const before = await stored();

    const withoutBinh = form({ members: [form().members[0], form().members[2]] });
    expect(await updateGroup(ownerId, groupId, 0, withoutBinh)).toEqual({
      memberInUse: "Bình",
      rows: 3,
    });
    // Both Bình and Chi are in use: the first column is reported.
    const onlyAn = form({ members: [form().members[0], { name: "Dũng" }] });
    expect(await updateGroup(ownerId, groupId, 0, onlyAn)).toEqual({
      memberInUse: "Bình",
      rows: 3,
    });
    expect(await stored()).toEqual(before);
  });

  it("drops a person with no rows", async () => {
    await addRow({ payer: ids[1] });
    const withoutChi = form({ members: form().members.slice(0, 2) });
    expect(await updateGroup(ownerId, groupId, 0, withoutChi)).toBe("ok");
    expect((await stored()).members).toHaveLength(2);
  });

  it("does not turn the fund off while rows are paid from it", async () => {
    const funded = { fundEnabled: true, fundPerPerson: 100_000 };
    await updateGroup(ownerId, groupId, 0, form(funded));
    await addRow({ payer: "fund" });
    await addRow({ payer: "fund" });
    const before = await stored();
    expect(await updateGroup(ownerId, groupId, 1, form({ name: "Khác" }))).toEqual({ fundRows: 2 });
    expect(await stored()).toEqual(before);

    await addRow({ payer: ids[2] });
    const both = form({ members: form().members.slice(0, 2) });
    expect(await updateGroup(ownerId, groupId, 1, both)).toEqual({ memberInUse: "Chi", rows: 1 });
    expect(await stored()).toEqual(before);
  });
});

describe("deleteGroup", () => {
  it("removes the group and its rows only", async () => {
    await addRow();
    await addRow();
    const other = await createGroup(ownerId, input());
    await GroupExpense.create({ groupId: other, date: "2026-12-31", amount: 1 });
    const { channelKey, version } = await stored();

    expect(await deleteGroup(newId(), groupId)).toBeNull();
    expect(await GroupExpense.countDocuments({ groupId })).toBe(2);
    expect(await deleteGroup(ownerId, groupId)).toEqual({ channelKey, version: version + 1 });
    expect(await ExpenseGroup.findById(groupId)).toBeNull();
    expect(await GroupExpense.countDocuments({ groupId })).toBe(0);
    expect(await GroupExpense.countDocuments({ groupId: other })).toBe(1);
    expect(await deleteGroup(ownerId, groupId)).toBeNull();
  });
});
