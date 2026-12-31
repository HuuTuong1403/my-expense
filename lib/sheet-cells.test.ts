import { describe, expect, it } from "vitest";
import {
  cellChange,
  cellText,
  moneyHint,
  parseMoney,
  pressCellKey,
  signedMoney,
} from "@/lib/sheet-cells";
import type { KeypadKey } from "@/lib/keypad";
import type { GroupRowClient } from "@/types";

const row = (extra: Partial<GroupRowClient> = {}): GroupRowClient => ({
  id: "r1",
  date: "2026-12-26",
  payer: "a",
  what: "Ăn tối",
  amount: 640_000,
  shares: {},
  ...extra,
});
const ids = ["a", "b", "c", "d"];

describe("money cells", () => {
  it("reads numbers, expressions, zero and nothing", () => {
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("  ")).toBeNull();
    expect(parseMoney("0")).toBe(0);
    expect(parseMoney("1.200.000")).toBe(1_200_000);
    expect(parseMoney("50k+20k")).toBe(70_000);
    expect(parseMoney("35.000 + 20.000 −")).toBe(55_000);
    expect(parseMoney("abc")).toBe("invalid");
    expect(parseMoney("9999999999999")).toBe("invalid");
  });

  it("types with the keypad, zero included", () => {
    const press = (...keys: KeypadKey[]) => keys.reduce(pressCellKey, "");
    expect(press("1", "8", "0", "000")).toBe("180.000");
    expect(press("0")).toBe("0");
    expect(press("000")).toBe("0");
    expect(press("0", "0")).toBe("0");
    expect(press("0", "5")).toBe("5");
    expect(press("0", "back")).toBe("");
    expect(press("5", "+", "3")).toBe("5 + 3");
    expect(press("0", "+")).toBe("0");
  });

  it("writes negative money with a minus sign", () => {
    expect(signedMoney(-300_000)).toBe("−300.000");
    expect(signedMoney(0)).toBe("0");
  });
});

describe("cellText", () => {
  it("starts an automatic cell empty and a typed one with its number", () => {
    expect(cellText(row(), "share:a")).toBe("");
    expect(cellText(row({ shares: { a: 0 } }), "share:a")).toBe("0");
    expect(cellText(row({ amount: 0 }), "amount")).toBe("");
    expect(cellText(row(), "amount")).toBe("640.000");
    expect(cellText(row(), "what")).toBe("Ăn tối");
  });
});

describe("cellChange", () => {
  const change = (column: Parameters<typeof cellChange>[1], draft: string, from = row()) =>
    cellChange(from, column, draft, cellText(from, column));

  it("is null without a real change", () => {
    expect(change("what", "Ăn tối")).toBeNull();
    expect(change("what", " Ăn tối ")).toBeNull();
    expect(change("amount", "640.000")).toBeNull();
    expect(change("amount", "640k")).toBeNull();
    expect(change("share:a", "")).toBeNull();
    expect(change("share:a", "0", row({ shares: { a: 0 } }))).toBeNull();
  });

  it("does not undo what someone else wrote meanwhile", () => {
    expect(cellChange(row({ what: "Của Bình" }), "what", "Ăn tối", "Ăn tối")).toBeNull();
  });

  it("carries the new value", () => {
    expect(change("what", " Ăn sáng ")).toEqual({ field: "what", value: "Ăn sáng" });
    expect(change("amount", "50k+20k")).toEqual({ field: "amount", value: 70_000 });
    expect(change("amount", "")).toEqual({ field: "amount", value: 0 });
    expect(change("share:a", "0")).toEqual({ field: "share", memberId: "a", value: 0 });
    expect(change("share:a", "160.000")).toEqual({ field: "share", memberId: "a", value: 160_000 });
    expect(change("share:a", "", row({ shares: { a: 5 } }))).toEqual({
      field: "share",
      memberId: "a",
      value: null,
    });
  });

  it("refuses an expression that cannot be computed", () => {
    expect(change("amount", "12+abc")).toBe("invalid");
  });
});

describe("moneyHint", () => {
  it("shows what each person gets while typing", () => {
    expect(moneyHint(row({ amount: 0 }), "amount", "180.000", ids)).toBe("Mỗi người 45.000 ₫");
    expect(moneyHint(row({ amount: 0 }), "amount", "100.000 + 80.000", ids)).toBe(
      "= 180.000 ₫ · Mỗi người 45.000 ₫",
    );
    expect(moneyHint(row({ amount: 200_000 }), "share:a", "80.000", ids)).toBe(
      "Còn lại mỗi người 40.000 ₫",
    );
    expect(moneyHint(row({ amount: 0 }), "amount", "", ids)).toBe("");
  });

  it("tells about a mistake", () => {
    expect(moneyHint(row({ amount: 100 }), "share:a", "200", ids)).toBe(
      "Tổng phần chia lớn hơn số tiền",
    );
    expect(moneyHint(row(), "amount", "5 abc", ids)).toBe("Phép tính chưa đúng");
  });
});
