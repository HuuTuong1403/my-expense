import type { GroupRowClient } from "@/types";

// Pure rules for group expenses. Kept free of server imports so the sheet can share it.
// All money is whole VND.

/** Payer id of a row paid from the group fund, and the fund's side of a settlement. */
export const FUND = "fund";

export type RowProblem = "over" | "under" | "payer";

export interface RowSplit {
  parts: Record<string, number>;
  problem: RowProblem | null;
}

/**
 * Typed cells keep their value, the others share what is left; the odd dong go
 * one each in column order. A row with no amount yet may still lack a payer.
 */
export function splitRow(row: GroupRowClient, memberIds: string[]): RowSplit {
  const typed = memberIds.filter((id) => Object.hasOwn(row.shares, id));
  const rest = row.amount - typed.reduce((sum, id) => sum + row.shares[id], 0);
  const free = memberIds.length - typed.length;
  const each = free > 0 && rest > 0 ? Math.floor(rest / free) : 0;
  let odd = free > 0 && rest > 0 ? rest - each * free : 0;

  const parts: Record<string, number> = {};
  for (const id of memberIds) {
    if (Object.hasOwn(row.shares, id)) {
      parts[id] = row.shares[id];
    } else {
      parts[id] = each + (odd > 0 ? 1 : 0);
      odd -= 1;
    }
  }

  let problem: RowProblem | null = null;
  if (rest < 0) problem = "over";
  else if (free === 0 && rest > 0) problem = "under";
  else if (row.amount > 0 && row.payer !== FUND && !memberIds.includes(row.payer ?? "")) {
    problem = "payer";
  }
  return { parts, problem };
}

export interface Fund {
  enabled: boolean;
  perPerson: number;
}

/** What is wrong with a row of this group: such rows are marked and left out of the totals. */
export function rowProblem(
  row: GroupRowClient,
  memberIds: string[],
  fund: Fund,
): RowProblem | null {
  const { problem } = splitRow(row, memberIds);
  // splitRow does not know whether the group has a fund.
  const noSuchFund = !fund.enabled && row.payer === FUND && row.amount > 0;
  return problem ?? (noSuchFund ? "payer" : null);
}

export interface MemberTotal {
  spent: number;
  contributed: number;
  paid: number;
  /** spent − contributed − paid; negative means money back. */
  due: number;
}

export interface GroupTotals {
  amount: number;
  contributed: number;
  paid: number;
  /** Contributions minus rows paid from the fund; 0 when the fund is off. */
  fundLeft: number;
  members: Record<string, MemberTotal>;
  /** Wrong rows, left out of every number above. */
  skipped: number;
}

export function groupTotals(
  rows: GroupRowClient[],
  memberIds: string[],
  fund: Fund,
): GroupTotals {
  const perPerson = fund.enabled ? fund.perPerson : 0;
  const members: Record<string, MemberTotal> = {};
  for (const id of memberIds) {
    members[id] = { spent: 0, contributed: perPerson, paid: 0, due: 0 };
  }

  const contributed = perPerson * memberIds.length;
  let amount = 0;
  let paid = 0;
  let fromFund = 0;
  let skipped = 0;
  for (const row of rows) {
    if (rowProblem(row, memberIds, fund)) {
      skipped += 1;
      continue;
    }
    const { parts } = splitRow(row, memberIds);
    amount += row.amount;
    for (const id of memberIds) members[id].spent += parts[id];
    if (row.payer === FUND) {
      fromFund += row.amount;
    } else if (row.payer && Object.hasOwn(members, row.payer)) {
      members[row.payer].paid += row.amount;
      paid += row.amount;
    }
  }

  for (const id of memberIds) {
    const member = members[id];
    member.due = member.spent - member.contributed - member.paid;
  }

  return {
    amount,
    contributed,
    paid,
    fundLeft: fund.enabled ? contributed - fromFund : 0,
    members,
    skipped,
  };
}

export interface Settlement {
  from: string;
  to: string;
  amount: number;
}

/**
 * With a fund everyone settles with it, payments in first. Without one, whoever
 * owes most pays whoever is owed most; ties go in column order.
 */
export function settle(
  totals: GroupTotals,
  memberIds: string[],
  fund: Fund,
): Settlement[] {
  const balances = memberIds.map((id) => ({ id, due: totals.members[id].due }));

  if (fund.enabled) {
    return [
      ...balances
        .filter(({ due }) => due > 0)
        .map(({ id, due }) => ({ from: id, to: FUND, amount: due })),
      ...balances
        .filter(({ due }) => due < 0)
        .map(({ id, due }) => ({ from: FUND, to: id, amount: -due })),
    ];
  }

  const list: Settlement[] = [];
  while (balances.length > 0) {
    const debtor = balances.reduce((top, next) => (next.due > top.due ? next : top));
    const creditor = balances.reduce((top, next) => (next.due < top.due ? next : top));
    const amount = Math.min(debtor.due, -creditor.due);
    if (amount <= 0) break;
    list.push({ from: debtor.id, to: creditor.id, amount });
    debtor.due -= amount;
    creditor.due += amount;
  }
  return list;
}
