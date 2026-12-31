import { personKey } from "@/lib/debt";
import type { GroupRowClient } from "@/types";

// Pure rules of the owner's group form. The server checks everything again.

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
  /** Fields taken away, the latest last, so that adding brings them back. */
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

/** The first field is the owner's and stays. */
export function removeMember(list: MemberList, index: number): MemberList {
  const member = list.members[index];
  if (index === 0 || !member || list.members.length <= MIN_MEMBERS) return list;
  const worthKeeping = member.id !== undefined || Boolean(member.name?.trim());
  return {
    members: list.members.filter((_, at) => at !== index),
    removed: worthKeeping ? [...list.removed, member] : list.removed,
  };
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
