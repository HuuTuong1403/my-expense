import { describe, expect, it } from "vitest";
import {
  evaluateAmount,
  formatAmountText,
  isPlainNumber,
} from "@/lib/amount-expression";

describe("evaluateAmount", () => {
  it.each([
    ["25000", 25000],
    ["25.000", 25000],
    ["1,200,000", 1200000],
    ["45k+15k", 60000],
    ["120k/3", 40000],
    ["1.5m", 1500000],
    ["2,5k", 2500],
    ["(10+5)*2k", 30000],
    ["10k x 3", 30000],
    ["25.000+5k", 30000],
    [" 10 k ", 10000],
    ["10k ÷ 4", 2500],
    ["10k × 2", 20000],
    ["-5k+10k", 5000],
    ["100/3", 33],
  ])("%s = %d", (input, expected) => {
    expect(evaluateAmount(input)).toBe(expected);
  });

  it.each([
    "100k-100k",
    "1/0",
    "abc",
    "5++",
    "(1",
    "",
    "1.2.3",
    "5k5",
  ])("%s is invalid", (input) => {
    expect(evaluateAmount(input)).toBeNull();
  });
});

describe("isPlainNumber", () => {
  it("accepts digits with separators", () => {
    expect(isPlainNumber("1.200.000")).toBe(true);
    expect(isPlainNumber("25000")).toBe(true);
  });

  it("rejects expressions and suffixes", () => {
    expect(isPlainNumber("5k")).toBe(false);
    expect(isPlainNumber("1+2")).toBe(false);
    expect(isPlainNumber("")).toBe(false);
  });
});

describe("formatAmountText", () => {
  it("groups thousands with dots", () => {
    expect(formatAmountText(1200000)).toBe("1.200.000");
    expect(formatAmountText(0)).toBe("0");
  });

  it("returns empty string for empty value", () => {
    expect(formatAmountText("")).toBe("");
  });
});
