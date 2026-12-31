import mongoose, { type FilterQuery } from "mongoose";
import { ExpenseGroup, type IExpenseGroup, type IGroupMember } from "@/models/expense-group";

// Who may do what with a group. Every read and write goes through here; the
// caller has connected to the database and takes both identities from the
// session and the device cookie, never from the request body.

export interface Visitor {
  userId: string | null;
  deviceHash: string | null;
}

export type GroupRef = { groupId: string } | { token: string };

export type ExpenseGroupDoc = IExpenseGroup & { _id: mongoose.Types.ObjectId };

export type GroupAccess =
  | { role: "owner" | "editor"; group: ExpenseGroupDoc; memberId: string }
  | { role: "reader" | "unnamed" | "full"; group: ExpenseGroupDoc; memberId: null };

export function isObjectId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);
}

/** A ref comes from the client, so a token may be anything. */
export function isToken(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

/**
 * Conditions under which the visitor holds a name, any one is enough. The
 * account counts first. The device counts only for a name with no account, or
 * for a signed-out visitor, so that two people sharing a computer keep their
 * own names. Empty without an identity: free names have nulls, which must
 * never match. `heldMember` is the same rule for a loaded group.
 */
export function heldNameFilters({ userId, deviceHash }: Visitor): FilterQuery<IExpenseGroup>[] {
  const filters: FilterQuery<IExpenseGroup>[] = [];
  const account = isObjectId(userId) ? userId : null;
  if (account) filters.push({ "members.userId": account });
  if (deviceHash) {
    filters.push({ members: { $elemMatch: account ? { deviceHash, userId: null } : { deviceHash } } });
  }
  return filters;
}

function heldMember(
  group: ExpenseGroupDoc,
  { userId, deviceHash }: Visitor,
): IGroupMember | undefined {
  const account = isObjectId(userId) ? userId : null;
  const own = account && group.members.find((member) => String(member.userId) === account);
  if (own) return own;
  if (!deviceHash) return undefined;
  return group.members.find(
    (member) => member.deviceHash === deviceHash && (!member.userId || !account),
  );
}

/** null: no such group, a dead link, or a groupId that is not the visitor's own. */
export async function resolveGroupAccess(
  ref: GroupRef,
  visitor: Visitor,
): Promise<GroupAccess | null> {
  const userId = isObjectId(visitor.userId) ? visitor.userId : null;
  let filter: FilterQuery<IExpenseGroup>;
  if ("groupId" in ref) {
    if (!userId || !isObjectId(ref.groupId)) return null;
    filter = { _id: ref.groupId, ownerId: userId };
  } else {
    if (!isToken(ref.token)) return null;
    filter = { linkToken: ref.token };
  }
  const group = (await ExpenseGroup.findOne(filter).lean()) as unknown as ExpenseGroupDoc | null;
  if (!group) return null;

  if (userId && String(group.ownerId) === userId) {
    return { role: "owner", group, memberId: String(group.members[0]._id) };
  }
  if (group.mode === "read") return { role: "reader", group, memberId: null };
  const held = heldMember(group, visitor);
  if (held) return { role: "editor", group, memberId: String(held._id) };
  const free = group.members.some((member) => !member.userId && !member.deviceHash);
  return { role: free ? "unnamed" : "full", group, memberId: null };
}

/** The condition for writing rows: the owner, or the link + edit mode + a held name. */
export function writeFilter(
  ref: GroupRef,
  visitor: Visitor,
): FilterQuery<IExpenseGroup> | null {
  const userId = isObjectId(visitor.userId) ? visitor.userId : null;
  if ("groupId" in ref) {
    return userId && isObjectId(ref.groupId) ? { _id: ref.groupId, ownerId: userId } : null;
  }
  if (!isToken(ref.token)) return null;
  const allowed: FilterQuery<IExpenseGroup>[] = heldNameFilters(visitor).map((held) => ({
    mode: "edit",
    ...held,
  }));
  if (userId) allowed.push({ ownerId: userId });
  return allowed.length ? { linkToken: ref.token, $or: allowed } : null;
}
