import { describe, expect, it } from "vitest";
import {
  debtNote,
  debtTotals,
  dueDebts,
  dueState,
  groupByPerson,
  moneyDirection,
  overdueText,
  personKey,
  shortDate,
} from "@/lib/debt";
import type { DebtClient } from "@/types";

const lan = { direction: "lend" as const, person: "Lan", note: "" };
const ha = { direction: "borrow" as const, person: "chị Hà", note: "Mua xe máy" };

const debt = (extra: Partial<DebtClient> = {}): DebtClient => ({
  id: "1",
  direction: "lend",
  person: "Lan",
  amount: 100_000,
  date: "2026-12-01",
  dueDate: null,
  walletId: null,
  walletUsable: false,
  note: "",
  payments: [],
  paidAmount: 0,
  remaining: 100_000,
  status: "active",
  ...extra,
});

describe("debt transactions", () => {
  it("words the four kinds of transaction", () => {
    expect(debtNote(lan, "opening")).toBe("Cho Lan vay");
    expect(debtNote(lan, "payment")).toBe("Lan trả nợ");
    expect(debtNote(ha, "opening")).toBe("Vay của chị Hà · Mua xe máy");
    expect(debtNote(ha, "payment")).toBe("Trả nợ chị Hà · Mua xe máy");
  });

  it("knows which way the money goes", () => {
    expect(moneyDirection("lend", "opening")).toBe("out");
    expect(moneyDirection("lend", "payment")).toBe("in");
    expect(moneyDirection("borrow", "opening")).toBe("in");
    expect(moneyDirection("borrow", "payment")).toBe("out");
  });
});

describe("debt people and dates", () => {
  it("matches one person however the name was typed", () => {
    expect(personKey("  LAN   Anh ")).toBe(personKey("Lan Anh"));
    expect(personKey("Hà".normalize("NFD"))).toBe(personKey("hà"));
    expect(personKey("Ha")).not.toBe(personKey("Hà"));
  });

  it("reads the promised date", () => {
    expect(dueState(null, "2026-12-31")).toBe("none");
    expect(dueState("2026-12-30", "2026-12-31")).toBe("late");
    expect(dueState("2026-12-31", "2026-12-31")).toBe("today");
    expect(dueState("2027-01-05", "2026-12-31")).toBe("upcoming");
  });

  it("groups by person, earliest promised date first", () => {
    const groups = groupByPerson([
      debt({ id: "1", person: "An" }),
      debt({ id: "2", person: "Minh", dueDate: "2026-12-28", remaining: 30_000 }),
      debt({ id: "3", person: "Lan", dueDate: "2027-01-05" }),
      debt({ id: "4", person: "minh", remaining: 20_000 }),
    ]);
    expect(groups.map((g) => g.person)).toEqual(["Minh", "Lan", "An"]);
    expect(groups[0].items.map((d) => d.id)).toEqual(["2", "4"]);
    expect(groups[0].remaining).toBe(50_000);
    expect(groups[0].dueDate).toBe("2026-12-28");
  });

  it("orders the same date by name", () => {
    const groups = groupByPerson([
      debt({ person: "Em" }),
      debt({ person: "Đức" }),
    ]);
    expect(groups.map((g) => g.person)).toEqual(["Đức", "Em"]);
  });
});

describe("due debts", () => {
  const today = "2026-12-31";

  it("writes the year only for a far date in another year", () => {
    expect(shortDate("2026-01-02", today)).toBe("02/01");
    expect(shortDate("2027-01-05", today)).toBe("05/01");
    // 179 and 180 days ahead.
    expect(shortDate("2027-06-28", today)).toBe("28/06");
    expect(shortDate("2027-06-29", today)).toBe("29/06/2027");
    expect(shortDate("2025-11-20", today)).toBe("20/11/2025");
  });

  it("counts the days a debt is overdue", () => {
    expect(overdueText("2026-12-30", today)).toBe("Quá hạn 1 ngày");
    expect(overdueText("2026-11-30", today)).toBe("Quá hạn 31 ngày");
  });

  it("lists active debts due by today, the most overdue first", () => {
    const items = [
      debt({ id: "today", dueDate: today }),
      debt({ id: "none" }),
      debt({ id: "later", dueDate: "2027-01-01" }),
      debt({ id: "settled", dueDate: "2026-12-01", status: "settled" }),
      debt({ id: "late", dueDate: "2026-12-28" }),
    ];
    expect(dueDebts(items, today).map((item) => item.id)).toEqual(["late", "today"]);
  });
});

describe("debt totals", () => {
  it("sums what is left in each direction", () => {
    expect(
      debtTotals([
        debt({ remaining: 70_000 }),
        debt({ direction: "borrow", remaining: 40_000 }),
      ]),
    ).toEqual({ lend: 70_000, borrow: 40_000 });
    expect(debtTotals([])).toEqual({ lend: 0, borrow: 0 });
  });
});
