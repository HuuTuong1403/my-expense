import { describe, expect, it } from "vitest";
import { FUND, groupTotals, rowProblem, settle, splitRow } from "@/lib/group-split";
import type { GroupTotals, Settlement } from "@/lib/group-split";
import type { GroupRowClient } from "@/types";

const m = ["a", "b", "c", "d"];
const noFund = { enabled: false, perPerson: 0 };
const fund = { enabled: true, perPerson: 500_000 };

const row = (extra: Partial<GroupRowClient> = {}): GroupRowClient => ({
  id: "1",
  date: "2026-12-26",
  payer: "a",
  what: "",
  amount: 100,
  shares: {},
  ...extra,
});

// Sample data of the design (docs/design/figma-plugin/src/group.js).
const sample = [
  row({ payer: FUND, what: "Thuê xe", amount: 1_200_000 }),
  row({ payer: "a", what: "Ăn tối", amount: 640_000 }),
  row({ payer: "b", what: "Vé tham quan", amount: 450_000, shares: { d: 0 } }),
  row({ payer: FUND, what: "Khách sạn", amount: 600_000 }),
  row({ payer: "c", what: "Cà phê", amount: 200_000, shares: { a: 80_000 } }),
];

function totalsWithDue(due: number[]): GroupTotals {
  return {
    amount: 0,
    contributed: 0,
    paid: 0,
    fundLeft: 0,
    skipped: 0,
    members: Object.fromEntries(
      due.map((value, i) => [
        m[i],
        { spent: 0, contributed: 0, paid: 0, due: value },
      ]),
    ),
  };
}

describe("splitting a row", () => {
  const parts = (extra: Partial<GroupRowClient>, ids = m) =>
    ids.map((id) => splitRow(row(extra), ids).parts[id]);

  it("shares evenly and hands the odd dong out in column order", () => {
    expect(parts({ amount: 640_000 })).toEqual([160_000, 160_000, 160_000, 160_000]);
    expect(parts({ amount: 100 }, ["a", "b", "c"])).toEqual([34, 33, 33]);
    expect(parts({ amount: 2 }, ["a", "b", "c"])).toEqual([1, 1, 0]);
  });

  it("keeps the typed cells and shares the rest", () => {
    expect(parts({ amount: 450_000, shares: { d: 0 } })).toEqual([150_000, 150_000, 150_000, 0]);
    expect(parts({ amount: 200_000, shares: { a: 80_000 } })).toEqual([80_000, 40_000, 40_000, 40_000]);
  });

  it("ignores cells of people who left", () => {
    expect(splitRow(row({ shares: { gone: 60 } }), m)).toEqual({
      parts: { a: 25, b: 25, c: 25, d: 25 },
      problem: null,
    });
  });

  it("tells what is wrong with a row", () => {
    const problem = (extra: Partial<GroupRowClient>) => splitRow(row(extra), m).problem;
    expect(problem({ shares: { a: 150 } })).toBe("over");
    expect(problem({ shares: { a: 30, b: 30, c: 30, d: 0 } })).toBe("under");
    expect(problem({ shares: { a: 0, b: 0, c: 0, d: 0 } })).toBe("under");
    expect(problem({ shares: { a: 25, b: 25, c: 25, d: 25 } })).toBeNull();
    expect(problem({ payer: null })).toBe("payer");
    expect(problem({ payer: "gone" })).toBe("payer");
    expect(problem({ payer: FUND })).toBeNull();
    expect(problem({ payer: null, shares: { a: 150 } })).toBe("over");
  });

  it("stays quiet about a row with no amount yet", () => {
    expect(splitRow(row({ amount: 0, payer: null }), m).problem).toBeNull();
    expect(splitRow(row({ amount: 0, shares: { a: 0 } }), m).problem).toBeNull();
    expect(splitRow(row({ amount: 0, shares: { a: 10 } }), m).problem).toBe("over");
  });
});

describe("rowProblem", () => {
  it("knows about the fund, which splitRow does not", () => {
    expect(rowProblem(row({ payer: FUND }), m, fund)).toBeNull();
    expect(rowProblem(row({ payer: FUND }), m, noFund)).toBe("payer");
    expect(rowProblem(row({ payer: FUND, amount: 0 }), m, noFund)).toBeNull();
    expect(rowProblem(row({ payer: FUND, shares: { a: 150 } }), m, noFund)).toBe("over");
    expect(rowProblem(row({ payer: null }), m, fund)).toBe("payer");
  });

  it("marks exactly the rows the totals leave out", () => {
    const rows = [
      row(),
      row({ payer: FUND }),
      row({ payer: null }),
      row({ shares: { a: 150 } }),
      row({ shares: { a: 0, b: 0, c: 0, d: 0 } }),
    ];
    for (const pool of [fund, noFund]) {
      const marked = rows.filter((item) => rowProblem(item, m, pool)).length;
      expect(groupTotals(rows, m, pool).skipped).toBe(marked);
    }
  });
});

describe("group totals", () => {
  it("adds up the sample sheet", () => {
    const totals = groupTotals(sample, m, fund);
    const column = (key: "spent" | "contributed" | "paid" | "due") =>
      m.map((id) => totals.members[id][key]);
    expect(column("spent")).toEqual([840_000, 800_000, 800_000, 650_000]);
    expect(column("contributed")).toEqual([500_000, 500_000, 500_000, 500_000]);
    expect(column("paid")).toEqual([640_000, 450_000, 200_000, 0]);
    expect(column("due")).toEqual([-300_000, -150_000, 100_000, 150_000]);
    expect(totals).toMatchObject({
      amount: 3_090_000,
      contributed: 2_000_000,
      paid: 1_290_000,
      fundLeft: 200_000,
      skipped: 0,
    });
  });

  it("leaves the fund out when it is off", () => {
    const totals = groupTotals(
      [row({ amount: 400 }), row({ payer: FUND })],
      m,
      { enabled: false, perPerson: 500_000 },
    );
    expect(totals).toMatchObject({
      amount: 400,
      contributed: 0,
      paid: 400,
      fundLeft: 0,
      skipped: 1,
    });
    expect(totals.members.a).toEqual({ spent: 100, contributed: 0, paid: 400, due: -300 });
  });

  it("counts wrong rows instead of adding them", () => {
    const totals = groupTotals(
      [
        row(),
        row({ shares: { a: 150 } }),
        row({ payer: null }),
        row({ payer: "gone" }),
        row({ payer: null, amount: 0 }),
      ],
      m,
      noFund,
    );
    expect(totals.amount).toBe(100);
    expect(totals.skipped).toBe(3);
  });
});

describe("settling up", () => {
  it("goes through the fund when there is one", () => {
    expect(settle(groupTotals(sample, m, fund), m, fund)).toEqual([
      { from: "c", to: FUND, amount: 100_000 },
      { from: "d", to: FUND, amount: 150_000 },
      { from: FUND, to: "a", amount: 300_000 },
      { from: FUND, to: "b", amount: 150_000 },
    ]);
  });

  it("pays each other without a fund, largest first", () => {
    expect(settle(totalsWithDue([-300, -150, 100, 350]), m, noFund)).toEqual([
      { from: "d", to: "a", amount: 300 },
      { from: "c", to: "b", amount: 100 },
      { from: "d", to: "b", amount: 50 },
    ]);
  });

  it("has nothing to do when everyone is even", () => {
    expect(settle(totalsWithDue([0, 0, 0, 0]), m, noFund)).toEqual([]);
    expect(settle(totalsWithDue([0, 0, 0, 0]), m, fund)).toEqual([]);
  });
});

describe("random sheets", () => {
  // Small seeded generator so a failure can be replayed.
  function random(seed: number) {
    let state = seed;
    return (max: number) => {
      state = (state * 48_271) % 2_147_483_647;
      return state % max;
    };
  }

  it("never loses a dong", () => {
    const next = random(20261231);
    for (let run = 0; run < 200; run++) {
      const ids = Array.from({ length: 2 + next(7) }, (_, i) => `m${i}`);
      const enabled = next(2) === 1;
      const pool = { enabled, perPerson: enabled ? next(1_000_000) : 0 };
      const payers = enabled ? [...ids, FUND] : ids;
      const rows = Array.from({ length: 1 + next(8) }, () => {
        const amount = next(2_000_000);
        const shares: Record<string, number> = {};
        for (const id of ids) {
          if (next(4) === 0) shares[id] = next(Math.floor(amount / ids.length) + 1);
        }
        return row({ payer: payers[next(payers.length)], amount, shares });
      });

      for (const item of rows) {
        const split = splitRow(item, ids);
        if (split.problem) continue;
        expect(ids.reduce((sum, id) => sum + split.parts[id], 0)).toBe(item.amount);
      }

      const totals = groupTotals(rows, ids, pool);
      const list: Settlement[] = settle(totals, ids, pool);
      const due = Object.fromEntries(ids.map((id) => [id, totals.members[id].due]));
      let left = totals.fundLeft;
      for (const { from, to, amount } of list) {
        expect(amount).toBeGreaterThan(0);
        if (from === FUND) left -= amount;
        else due[from] -= amount;
        if (to === FUND) left += amount;
        else due[to] += amount;
      }
      expect(Object.values(due).every((value) => value === 0)).toBe(true);
      expect(left).toBe(0);
      if (!enabled) expect(list.length).toBeLessThan(ids.length);
    }
  });
});
