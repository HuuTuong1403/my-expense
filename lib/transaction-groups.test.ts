import { describe, expect, it } from "vitest";
import { groupByDay } from "@/lib/transaction-groups";
import type { TransactionClient, TransactionType } from "@/types";

const row = (type: TransactionType, amount: number, occurredAt = "2026-12-28T03:00:00.000Z") =>
  ({ id: `${type}-${amount}`, type, amount, occurredAt }) as TransactionClient;

describe("groupByDay", () => {
  it("counts only income and expense in the day's total, keeping every row", () => {
    const groups = groupByDay([
      row("income", 100),
      row("expense", 30),
      row("debt", 500),
      row("transfer", 900),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].net).toBe(70);
    expect(groups[0].items.map((item) => item.type)).toEqual([
      "income",
      "expense",
      "debt",
      "transfer",
    ]);
  });

  it("groups by the Vietnam day in the order of the rows", () => {
    // 29 December, 00:30 in Vietnam
    const groups = groupByDay([
      row("expense", 1, "2026-12-28T17:30:00.000Z"),
      row("expense", 2),
    ]);

    expect(groups.map((group) => [group.dateKey, group.net])).toEqual([
      ["2026-12-29", -1],
      ["2026-12-28", -2],
    ]);
  });
});
