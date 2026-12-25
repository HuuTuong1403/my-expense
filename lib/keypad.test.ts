import { describe, expect, it } from "vitest";
import { keypadText, keypadValue, pressKey, type KeypadKey } from "@/lib/keypad";

function type(...keys: KeypadKey[]) {
  return keys.reduce((text, key) => pressKey(text, key), "");
}

describe("pressKey", () => {
  it("groups thousands while typing", () => {
    expect(type("3", "5", "000")).toBe("35.000");
  });

  it("builds an expression with each number grouped", () => {
    expect(type("3", "5", "000", "+", "2", "0", "000")).toBe("35.000 + 20.000");
  });

  it("ignores leading zeros and a leading operator", () => {
    expect(type("0", "000", "+", "7")).toBe("7");
  });

  it("does not start the second number with zeros", () => {
    expect(type("5", "+", "000", "0", "2")).toBe("5 + 2");
  });

  it("replaces the last operator instead of stacking them", () => {
    expect(type("5", "+", "×", "2")).toBe("5 × 2");
  });

  it("deletes one digit, then the operator, regrouping what is left", () => {
    expect(type("1", "2", "3", "4", "back")).toBe("123");
    expect(type("5", "+", "2", "back")).toBe("5 +");
    expect(type("5", "+", "2", "back", "back")).toBe("5");
    expect(type("5", "back", "back")).toBe("");
  });

  it("stops at 12 digits per number", () => {
    const keys = Array.from({ length: 11 }, () => "9" as KeypadKey);
    expect(type(...keys, "000")).toBe("99.999.999.999");
    expect(type(...keys, "9", "9")).toBe("999.999.999.999");
  });
});

describe("keypadValue", () => {
  it("evaluates every operator", () => {
    expect(keypadValue("35.000 + 20.000")).toBe(55000);
    expect(keypadValue("35.000 − 20.000")).toBe(15000);
    expect(keypadValue("35.000 × 2")).toBe(70000);
    expect(keypadValue("120.000 ÷ 3")).toBe(40000);
  });

  it("ignores an operator still waiting for its number", () => {
    expect(keypadValue("35.000 +")).toBe(35000);
  });

  it("is empty when there is nothing or the result is not positive", () => {
    expect(keypadValue("")).toBe("");
    expect(keypadValue("5 − 9")).toBe("");
  });
});

describe("keypadText", () => {
  it("keeps the expression while it still gives the amount", () => {
    expect(keypadText("35.000 + 20.000", 55000)).toBe("35.000 + 20.000");
    expect(keypadText("35.000 +", 35000)).toBe("35.000 +");
  });

  it("follows an amount set from elsewhere", () => {
    expect(keypadText("35.000 + 20.000", 89000)).toBe("89.000");
    expect(keypadText("35.000", "")).toBe("");
  });
});
