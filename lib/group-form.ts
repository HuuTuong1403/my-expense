import { personKey } from "@/lib/debt";
import type { GroupRowClient } from "@/types";

// Pure rules of the owner's group form, and the server's answers the screens react to. The server checks everything again.

/** The server's refusal of a form filled from an older version of the group. */
export const GROUP_CHANGED = "Nhóm vừa được sửa ở máy khác, hãy kiểm tra lại";

/** Answers to a write of the sheet that the device has to tell apart. */
export const ROW_GONE = "Dòng này vừa bị xóa";
export const TRY_AGAIN = "Có lỗi xảy ra, hãy thử lại";
export const WRITE_DENIED = "Bạn không còn quyền sửa bảng này";
export const GROUP_NOT_FOUND = "Không tìm thấy nhóm";
/** The owner's login ran out. Worth sending again after signing in. */
export const SIGNED_OUT = "Phiên đăng nhập đã hết hạn, hãy đăng nhập lại";

/** What the device says when a change is lost because its person may not edit any more. */
export const NOT_SAVED = "Thay đổi vừa rồi chưa được lưu";

export const MIN_MEMBERS = 2;
export const MAX_MEMBERS = 20;

export interface DraftMember {
  /** Identifies the field while the form is open. */
  key: string;
  /** Only a person the group already has. */
  id?: string;
  /** null only for the owner's untouched field, which shows the account's name. */
  name: string | null;
}

export interface MemberList {
  members: DraftMember[];
  /** Fields taken off the end, the latest last, so that adding brings them back. */
  removed: DraftMember[];
}

export function addMember(list: MemberList, key: string): MemberList {
  if (list.members.length >= MAX_MEMBERS) return list;
  const back = list.removed.at(-1);
  return {
    members: [...list.members, back ?? { key, name: "" }],
    removed: back ? list.removed.slice(0, -1) : list.removed,
  };
}

/**
 * Removes one chosen person, for good: adding must not bring them back, or a new
 * name typed over theirs would take over their id and the device that holds it.
 * The first field is the owner's and stays.
 */
export function removeMember(list: MemberList, index: number): MemberList {
  if (index === 0 || !list.members[index] || list.members.length <= MIN_MEMBERS) return list;
  return { ...list, members: list.members.filter((_, at) => at !== index) };
}

/** Lowers the count by one: the last field is set aside for the next add. */
export function removeLastMember(list: MemberList): MemberList {
  const index = list.members.length - 1;
  const next = removeMember(list, index);
  if (next === list) return list;
  const member = list.members[index];
  const worthKeeping = member.id !== undefined || Boolean(member.name?.trim());
  return worthKeeping ? { ...next, removed: [...list.removed, member] } : next;
}

export type NameError = "empty" | "duplicate" | null;

export function memberNameErrors(names: string[]): NameError[] {
  const seen = new Set<string>();
  return names.map((name) => {
    const key = personKey(name);
    if (!key) return "empty";
    if (seen.has(key)) return "duplicate";
    seen.add(key);
    return null;
  });
}

/** Rows that keep a person in the group: they paid, or have a typed cell. */
export function memberRows(
  rows: Pick<GroupRowClient, "payer" | "shares">[],
  memberId: string,
): number {
  return rows.filter((row) => row.payer === memberId || Object.hasOwn(row.shares, memberId))
    .length;
}
