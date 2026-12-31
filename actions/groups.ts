"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import {
  createGroup,
  deleteGroup,
  releaseMember,
  rotateLink,
  setMode,
  updateGroup,
} from "@/lib/group-members";
import { announce } from "@/lib/group-realtime";
import { fail, ok, requireUserId } from "@/lib/session";
import {
  groupCreateSchema,
  groupIdSchema,
  groupModeSchema,
  groupReleaseSchema,
  groupUpdateSchema,
} from "@/lib/validations/group";
import { ExpenseGroup } from "@/models/expense-group";
import { GroupExpense } from "@/models/group-expense";
import type { GroupSummary } from "@/types";

// The owner's actions. Everything is filtered by the signed-in user.

const INVALID = "Dữ liệu không hợp lệ";
const NOT_FOUND = "Không tìm thấy nhóm";
const CHANGED = "Nhóm vừa được sửa ở máy khác, hãy kiểm tra lại";
const MAX_GROUPS = 50;

function revalidateGroups() {
  revalidatePath("/groups", "layout");
}

/** Tells the open pages of a group that still exists about its current version. */
async function announceGroup(groupId: string) {
  const group = await ExpenseGroup.findById(groupId, { channelKey: 1, version: 1 }).lean();
  if (group) after(() => announce(group.channelKey, group.version));
}

export async function listGroupsAction() {
  const userId = await requireUserId();
  const groups = await ExpenseGroup.find(
    { ownerId: userId },
    { name: 1, "members.name": 1 },
  )
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  const sums = await GroupExpense.aggregate<{
    _id: mongoose.Types.ObjectId;
    rowCount: number;
    total: number;
  }>([
    { $match: { groupId: { $in: groups.map((group) => group._id) } } },
    { $group: { _id: "$groupId", rowCount: { $sum: 1 }, total: { $sum: "$amount" } } },
  ]);
  const byGroup = new Map(sums.map((sum) => [String(sum._id), sum]));

  return ok(
    groups.map((group): GroupSummary => {
      const sum = byGroup.get(String(group._id));
      return {
        id: String(group._id),
        name: group.name,
        memberNames: group.members.map((member) => member.name),
        rowCount: sum?.rowCount ?? 0,
        total: sum?.total ?? 0,
      };
    }),
  );
}

export async function createGroupAction(input: unknown) {
  const parsed = groupCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  if ((await ExpenseGroup.countDocuments({ ownerId: userId })) >= MAX_GROUPS) {
    return fail(`Tối đa ${MAX_GROUPS} nhóm`);
  }
  const id = await createGroup(userId, parsed.data);
  revalidateGroups();
  return ok({ id });
}

export async function updateGroupAction(input: unknown) {
  const parsed = groupUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, settingsVersion, ...fields } = parsed.data;
  const result = await updateGroup(userId, id, settingsVersion, fields);
  if (result === "missing") return fail(NOT_FOUND);
  if (result === "changed") return fail(CHANGED);
  if (result !== "ok") {
    return fail(
      "memberInUse" in result
        ? `Chưa bớt được ${result.memberInUse}: còn ${result.rows} dòng chi liên quan`
        : `Còn ${result.fundRows} dòng chi từ quỹ, hãy đổi người chi trước`,
    );
  }
  await announceGroup(id);
  revalidateGroups();
  return ok();
}

export async function setGroupModeAction(input: unknown) {
  const parsed = groupModeSchema.safeParse(input);
  if (!parsed.success) {
    return fail(INVALID);
  }
  const userId = await requireUserId();
  const { id, mode } = parsed.data;
  if (!(await setMode(userId, id, mode))) return fail(NOT_FOUND);
  await announceGroup(id);
  revalidateGroups();
  return ok();
}

export async function rotateGroupLinkAction(input: unknown) {
  const parsed = groupIdSchema.safeParse(input);
  if (!parsed.success) {
    return fail(INVALID);
  }
  const userId = await requireUserId();
  const rotated = await rotateLink(userId, parsed.data.id);
  if (!rotated) return fail(NOT_FOUND);
  // The open pages listen on the old channel.
  after(() => announce(rotated.oldChannelKey, rotated.version));
  revalidateGroups();
  return ok();
}

export async function releaseMemberAction(input: unknown) {
  const parsed = groupReleaseSchema.safeParse(input);
  if (!parsed.success) {
    return fail(INVALID);
  }
  const userId = await requireUserId();
  const { id, memberId } = parsed.data;
  if (!(await releaseMember(userId, id, memberId))) {
    // The owner's name, or nobody of this group.
    const own = await ExpenseGroup.exists({ _id: id, ownerId: userId });
    return fail(own ? INVALID : NOT_FOUND);
  }
  await announceGroup(id);
  revalidateGroups();
  return ok();
}

export async function deleteGroupAction(input: unknown) {
  const parsed = groupIdSchema.safeParse(input);
  if (!parsed.success) {
    return fail(INVALID);
  }
  const userId = await requireUserId();
  const deleted = await deleteGroup(userId, parsed.data.id);
  if (!deleted) return fail(NOT_FOUND);
  after(() => announce(deleted.channelKey, deleted.version));
  revalidateGroups();
  return ok();
}
