import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { withMongoTransaction } from "@/lib/balance";
import { cleanPerson } from "@/lib/debt";
import {
  heldNameFilters,
  isObjectId,
  isToken,
  resolveGroupAccess,
  type ExpenseGroupDoc,
  type Visitor,
} from "@/lib/group-access";
import { FUND } from "@/lib/group-split";
import { ExpenseGroup, type IGroupMember } from "@/models/expense-group";
import { GroupExpense } from "@/models/group-expense";
import type { GroupMode } from "@/types";

// Writes of a group and its members. The caller has connected to the database
// and validated the input. Every successful change adds 1 to `version`.

export type GroupInput = {
  name: string;
  members: { id?: string; name: string }[];
  fundEnabled: boolean;
  fundPerPerson: number;
};

export type UpdateResult =
  | "ok"
  | "missing"
  | "changed"
  /** `memberInUse` is the name of the person who cannot be removed. */
  | { memberInUse: string; rows: number }
  | { fundRows: number };

/** 128 random bits, for links and channels. */
function randomKey(): string {
  return randomBytes(16).toString("base64url");
}

function freeName(_id: mongoose.Types.ObjectId, name: string): IGroupMember {
  return { _id, name: cleanPerson(name), userId: null, deviceHash: null, joinedAt: null };
}

export async function createGroup(ownerId: string, input: GroupInput): Promise<string> {
  const members = input.members.map(({ name }, index) => ({
    ...freeName(new mongoose.Types.ObjectId(), name),
    ...(index === 0 && { userId: new mongoose.Types.ObjectId(ownerId), joinedAt: new Date() }),
  }));
  const group = await ExpenseGroup.create({
    ownerId,
    name: input.name,
    linkToken: randomKey(),
    channelKey: randomKey(),
    members,
    fundEnabled: input.fundEnabled,
    fundPerPerson: input.fundPerPerson,
  });
  return String(group._id);
}

/** Carries a refusal out of the transaction, which rolls it back. */
class Refused extends Error {
  constructor(readonly result: UpdateResult) {
    super("refused");
  }
}

/**
 * Edits the group, if `version` is still its `settingsVersion`. The owner stays
 * first; the others follow the input order.
 */
export async function updateGroup(
  ownerId: string,
  groupId: string,
  version: number,
  input: GroupInput,
): Promise<UpdateResult> {
  if (!isObjectId(groupId)) return "missing";
  const own = { _id: groupId, ownerId };
  // Outside the transaction, whose callback may be retried.
  const newIds = input.members.map(() => new mongoose.Types.ObjectId());
  try {
    return await withMongoTransaction<UpdateResult>(async (session) => {
      const current = (await ExpenseGroup.findOne(own)
        .session(session)
        .lean()) as unknown as ExpenseGroupDoc | null;
      if (!current) return "missing";
      if (current.settingsVersion !== version) return "changed";

      const byId = new Map(current.members.map((member) => [String(member._id), member]));
      const kept = new Set<string>();
      const members: IGroupMember[] = [];
      for (const [index, { id, name }] of input.members.entries()) {
        if (id === undefined) {
          members.push(freeName(newIds[index], name));
          continue;
        }
        const member = byId.get(id);
        if (!member || kept.has(id)) return "changed";
        kept.add(id);
        members.push({ ...member, name: cleanPerson(name) });
      }
      const first = members.findIndex(
        (member) => String(member._id) === String(current.members[0]._id),
      );
      if (first < 0) return "changed";
      members.unshift(...members.splice(first, 1));

      // The group is written before the rows are counted: a row write in
      // between also touches the group, so one of the two conflicts.
      const claimed = await ExpenseGroup.updateOne(
        { ...own, settingsVersion: version },
        {
          $set: {
            name: input.name,
            members,
            fundEnabled: input.fundEnabled,
            fundPerPerson: input.fundPerPerson,
          },
          $inc: { version: 1, settingsVersion: 1 },
        },
        { session, runValidators: true },
      );
      if (claimed.matchedCount === 0) return "changed";

      // Operations in a session run one after another.
      for (const [id, member] of byId) {
        if (kept.has(id)) continue;
        const rows = await GroupExpense.countDocuments({
          groupId,
          $or: [{ payer: id }, { [`shares.${id}`]: { $exists: true } }],
        }).session(session);
        if (rows > 0) throw new Refused({ memberInUse: member.name, rows });
      }
      if (current.fundEnabled && !input.fundEnabled) {
        const fundRows = await GroupExpense.countDocuments({ groupId, payer: FUND }).session(
          session,
        );
        if (fundRows > 0) throw new Refused({ fundRows });
      }
      return "ok";
    });
  } catch (error) {
    if (error instanceof Refused) return error.result;
    throw error;
  }
}

export async function setMode(
  ownerId: string,
  groupId: string,
  mode: GroupMode,
): Promise<boolean> {
  if (!isObjectId(groupId)) return false;
  const own = { _id: groupId, ownerId };
  const changed = await ExpenseGroup.updateOne(
    { ...own, mode: { $ne: mode } },
    { $set: { mode }, $inc: { version: 1 } },
    { runValidators: true },
  );
  return changed.matchedCount > 0 || (await ExpenseGroup.exists(own)) !== null;
}

/** New link and channel; names stay held. The old channel is told about it. */
export async function rotateLink(
  ownerId: string,
  groupId: string,
): Promise<{ oldChannelKey: string; version: number } | null> {
  if (!isObjectId(groupId)) return null;
  const old = await ExpenseGroup.findOneAndUpdate(
    { _id: groupId, ownerId },
    { $set: { linkToken: randomKey(), channelKey: randomKey() }, $inc: { version: 1 } },
  ).lean();
  // The document from before the update, which added 1.
  return old ? { oldChannelKey: old.channelKey, version: old.version + 1 } : null;
}

/** Frees a name; its numbers stay. The owner's name cannot be freed. */
export async function releaseMember(
  ownerId: string,
  groupId: string,
  memberId: string,
): Promise<boolean> {
  if (!isObjectId(groupId) || !isObjectId(memberId)) return false;
  const own = { _id: groupId, ownerId, "members.0._id": { $ne: memberId } };
  const released = await ExpenseGroup.updateOne(
    {
      ...own,
      members: {
        $elemMatch: {
          _id: memberId,
          $or: [{ userId: { $ne: null } }, { deviceHash: { $ne: null } }],
        },
      },
    },
    {
      $set: {
        "members.$[member].userId": null,
        "members.$[member].deviceHash": null,
        "members.$[member].joinedAt": null,
      },
      $inc: { version: 1 },
    },
    { arrayFilters: [{ "member._id": memberId }] },
  );
  // A name that is already free counts as released.
  return (
    released.matchedCount > 0 ||
    (await ExpenseGroup.exists({ ...own, "members._id": memberId })) !== null
  );
}

/** Takes a free name. A visitor who already holds one keeps it and gets "ok". */
export async function claimMember(
  token: string,
  memberId: string,
  visitor: Visitor,
): Promise<"ok" | "taken" | "missing" | "closed"> {
  const held = heldNameFilters(visitor);
  if (!isToken(token) || !isObjectId(memberId) || !held.length) return "missing";

  // One conditional update: two visitors cannot take one name, and one visitor
  // cannot take two, because the condition is checked again on a conflict.
  const claimed = await ExpenseGroup.updateOne(
    {
      linkToken: token,
      mode: "edit",
      members: { $elemMatch: { _id: memberId, userId: null, deviceHash: null } },
      $nor: held,
    },
    {
      $set: {
        "members.$[member].userId": isObjectId(visitor.userId) ? visitor.userId : null,
        "members.$[member].deviceHash": visitor.deviceHash || null,
        "members.$[member].joinedAt": new Date(),
      },
      $inc: { version: 1 },
    },
    { arrayFilters: [{ "member._id": memberId }] },
  );
  if (claimed.matchedCount > 0) return "ok";

  const access = await resolveGroupAccess({ token }, visitor);
  if (!access) return "missing";
  if (access.group.mode === "read") return "closed";
  if (access.memberId) return "ok";
  return access.group.members.some((member) => String(member._id) === memberId)
    ? "taken"
    : "missing";
}

/**
 * Adds the account to the name the device holds, unless the account already has
 * a name in the group. Another account's name is never taken over.
 */
export async function linkAccount(groupId: string, visitor: Visitor): Promise<void> {
  const { userId, deviceHash } = visitor;
  if (!isObjectId(groupId) || !isObjectId(userId) || !deviceHash) return;
  const nameless = { deviceHash, userId: null };
  const group = await ExpenseGroup.findOne({ _id: groupId }).lean();
  const member = group?.members.find(
    (item) => item.deviceHash === deviceHash && !item.userId,
  );
  if (!member) return;
  await ExpenseGroup.updateOne(
    {
      _id: groupId,
      "members.userId": { $ne: userId },
      members: { $elemMatch: { _id: member._id, ...nameless } },
    },
    { $set: { "members.$[member].userId": userId }, $inc: { version: 1 } },
    { arrayFilters: [{ "member._id": member._id }] },
  );
}

/**
 * Deletes a group with all its rows. `version` is one above the last, for the
 * message telling the open pages.
 */
export async function deleteGroup(
  ownerId: string,
  groupId: string,
): Promise<{ channelKey: string; version: number } | null> {
  if (!isObjectId(groupId)) return null;
  return withMongoTransaction(async (session) => {
    const group = await ExpenseGroup.findOneAndDelete(
      { _id: groupId, ownerId },
      { session },
    ).lean();
    if (!group) return null;
    await GroupExpense.deleteMany({ groupId }, { session });
    return { channelKey: group.channelKey, version: group.version + 1 };
  });
}
