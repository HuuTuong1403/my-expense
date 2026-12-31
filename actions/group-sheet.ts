"use server";

import { unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { auth } from "@/auth";
import { toVnDateKey } from "@/lib/date-range";
import {
  isObjectId,
  resolveGroupAccess,
  type ExpenseGroupDoc,
  type GroupRef,
  type Visitor,
} from "@/lib/group-access";
import {
  GROUP_NOT_FOUND,
  ROW_GONE,
  SIGNED_OUT,
  TRY_AGAIN,
  WRITE_DENIED,
} from "@/lib/group-form";
import { hashDevice, newDeviceToken, readDeviceToken, saveDeviceToken } from "@/lib/group-device";
import { claimMember, linkAccount } from "@/lib/group-members";
import { announce, channelName, realtimeConfigured, realtimeToken } from "@/lib/group-realtime";
import {
  addRow,
  deleteRow,
  setCell,
  type CellChange,
  type RowInput,
  type WriteResult,
} from "@/lib/group-rows";
import { connectDB } from "@/lib/mongodb";
import { fail, ok } from "@/lib/session";
import {
  addRowSchema,
  claimSchema,
  deleteRowSchema,
  groupRefSchema,
  setCellSchema,
} from "@/lib/validations/group";
import { ExpenseGroup } from "@/models/expense-group";
import { GroupExpense } from "@/models/group-expense";
import type { GroupRowClient, GroupSheet, GroupView, RealtimeGrant } from "@/types";

// Actions of the sheet, open to people who are not signed in. Who is asking
// comes only from the session and the device cookie, the role only from
// lib/group-access. Refs, links, channel keys and cookies are never logged.

const INVALID = "Dữ liệu không hợp lệ";

const REFUSED = {
  denied: WRITE_DENIED,
  gone: ROW_GONE,
  full: "Tối đa 500 dòng mỗi nhóm",
  invalid: INVALID,
};

const CLAIM_REFUSED = {
  taken: "Tên này vừa có người chọn",
  closed: "Nhóm đang ở chế độ Người đọc",
  missing: GROUP_NOT_FOUND,
};

/** An unexpected error must not reach a stranger. */
async function guarded<T>(work: () => Promise<T>): Promise<T | ReturnType<typeof fail>> {
  try {
    await connectDB();
    return await work();
  } catch (error) {
    unstable_rethrow(error);
    // Only the name: a message may quote the query.
    console.error("[groups] action failed", error instanceof Error ? error.name : "unknown");
    return fail(TRY_AGAIN);
  }
}

async function sessionUserId(): Promise<string | null> {
  const id = (await auth())?.user?.id;
  return isObjectId(id) ? id : null;
}

async function currentVisitor(): Promise<Visitor> {
  const [userId, device] = await Promise.all([sessionUserId(), readDeviceToken()]);
  return { userId, deviceHash: device ? hashDevice(device) : null };
}

/** Built field by field: a group document holds identities and secrets. */
async function toSheet(
  group: ExpenseGroupDoc,
  role: GroupSheet["role"],
  memberId: string | null,
): Promise<GroupSheet> {
  const rows = await GroupExpense.find({ groupId: group._id }).sort({ _id: 1 }).lean();
  return {
    id: String(group._id),
    name: group.name,
    mode: group.mode,
    version: group.version,
    settingsVersion: group.settingsVersion,
    role,
    memberId,
    members: group.members.map((member) => ({
      id: String(member._id),
      name: member.name,
      joinedAt: role === "owner" && member.joinedAt ? member.joinedAt.toISOString() : null,
      claimed: Boolean(member.userId || member.deviceHash),
    })),
    fundEnabled: group.fundEnabled,
    fundPerPerson: group.fundPerPerson,
    rows: rows.map(
      (row): GroupRowClient => ({
        id: String(row._id),
        date: row.date,
        payer: row.payer,
        what: row.what,
        amount: row.amount,
        shares: { ...row.shares },
      }),
    ),
    today: toVnDateKey(new Date()),
    ...(role === "owner" && { linkPath: `/nhom/${group.linkToken}` }),
  };
}

function isLinkOnly(ref: unknown): boolean {
  return typeof ref === "object" && ref !== null && "token" in ref && !("groupId" in ref);
}

/** Only the owner has a group's id, and has to be signed in. The group is not looked up. */
function needsLogin(ref: GroupRef, visitor: Visitor): boolean {
  return "groupId" in ref && !visitor.userId;
}

/** Never sets a cookie: that is left to picking a name and to asking for a permit. */
export async function getGroupViewAction(ref: GroupRef) {
  return guarded(async () => {
    const parsed = groupRefSchema.safeParse(ref);
    if (!parsed.success) {
      // A cut-off or mistyped link opens like a dead one.
      return isLinkOnly(ref) ? ok<GroupView>({ state: "gone" }) : fail(INVALID);
    }
    const visitor = await currentVisitor();
    if (needsLogin(parsed.data, visitor)) return ok<GroupView>({ state: "signedOut" });
    let access = await resolveGroupAccess(parsed.data, visitor);
    if (access && visitor.userId && visitor.deviceHash) {
      // A name picked before signing in goes to the account.
      await linkAccount(String(access.group._id), visitor);
      access = await resolveGroupAccess(parsed.data, visitor);
    }
    if (!access) return ok<GroupView>({ state: "gone" });

    const { group } = access;
    if (access.role === "unnamed") {
      return ok<GroupView>({
        state: "pick",
        name: group.name,
        members: group.members.map((member) => ({
          id: String(member._id),
          name: member.name,
          claimed: Boolean(member.userId || member.deviceHash),
        })),
      });
    }
    if (access.role === "full") {
      return ok<GroupView>({ state: "full", name: group.name, memberCount: group.members.length });
    }
    const sheet = await toSheet(group, access.role, access.memberId);
    return ok<GroupView>({ state: "sheet", sheet });
  });
}

export async function claimMemberAction(input: { token: string; memberId: string }) {
  return guarded(async () => {
    const parsed = claimSchema.safeParse(input);
    if (!parsed.success) return fail(INVALID);
    const { token, memberId } = parsed.data;
    const userId = await sessionUserId();
    const device = (await readDeviceToken()) ?? newDeviceToken();
    const result = await claimMember(token, memberId, { userId, deviceHash: hashDevice(device) });
    if (result !== "ok") return fail(CLAIM_REFUSED[result]);
    await saveDeviceToken(device);
    const group = await ExpenseGroup.findOne(
      { linkToken: token },
      { channelKey: 1, version: 1 },
    ).lean();
    // Gone only when the link was changed just now, which was announced.
    if (group) after(() => announce(group.channelKey, group.version));
    return ok();
  });
}

/** Announces a write and tells its version, or says why nothing was written. */
async function written(result: WriteResult, ref: GroupRef, visitor: Visitor) {
  if (typeof result === "string") {
    if (needsLogin(ref, visitor)) return fail(SIGNED_OUT);
    if (result === "denied" && !(await resolveGroupAccess(ref, visitor))) return fail(GROUP_NOT_FOUND);
    return fail(REFUSED[result]);
  }
  after(() => announce(result.channelKey, result.version));
  return ok({ version: result.version });
}

export async function addRowAction(input: { ref: GroupRef; row: RowInput }) {
  return guarded(async () => {
    const parsed = addRowSchema.safeParse(input);
    if (!parsed.success) return fail(INVALID);
    const { ref, row } = parsed.data;
    const visitor = await currentVisitor();
    return written(await addRow(ref, visitor, row), ref, visitor);
  });
}

export async function setCellAction(input: { ref: GroupRef; rowId: string; change: CellChange }) {
  return guarded(async () => {
    const parsed = setCellSchema.safeParse(input);
    if (!parsed.success) return fail(INVALID);
    const { ref, rowId, change } = parsed.data;
    const visitor = await currentVisitor();
    return written(await setCell(ref, visitor, rowId, change), ref, visitor);
  });
}

export async function deleteRowAction(input: { ref: GroupRef; rowId: string }) {
  return guarded(async () => {
    const parsed = deleteRowSchema.safeParse(input);
    if (!parsed.success) return fail(INVALID);
    const { ref, rowId } = parsed.data;
    const visitor = await currentVisitor();
    return written(await deleteRow(ref, visitor, rowId), ref, visitor);
  });
}

/**
 * A permit to listen to the group's channel; null when realtime is not set up.
 * Also gives a device without a name its cookie, before it picks one: if the
 * answer to picking gets lost, the device is still the one that holds the name.
 */
export async function getRealtimeGrantAction(ref: GroupRef) {
  return guarded(async () => {
    const parsed = groupRefSchema.safeParse(ref);
    if (!parsed.success) return fail(INVALID);
    const userId = await sessionUserId();
    let device = await readDeviceToken();
    const access = await resolveGroupAccess(parsed.data, {
      userId,
      deviceHash: device ? hashDevice(device) : null,
    });
    if (!access) return fail(GROUP_NOT_FOUND);

    let clientId: string;
    if (access.memberId) {
      clientId = `m-${access.memberId}`;
    } else {
      if (!device) {
        device = newDeviceToken();
        await saveDeviceToken(device);
      }
      // The id stays the same for a device, to count as one user at Ably.
      clientId = `d-${hashDevice(device).slice(0, 16)}`;
    }
    if (!realtimeConfigured()) return ok<RealtimeGrant | null>(null);

    const { channelKey } = access.group;
    return ok<RealtimeGrant | null>({
      token: realtimeToken({
        channelKey,
        clientId,
        canEdit: access.memberId !== null,
        now: new Date(),
      }),
      channel: channelName(channelKey),
      clientId,
    });
  });
}
