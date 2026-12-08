import { describe, expect, it } from "vitest";
import { walletInOutMatch, walletMatch } from "@/lib/wallet-filter";

const ID = "64b7f0c2a1b2c3d4e5f60718";

describe("walletMatch", () => {
  it("matches every wallet when none is selected", () => {
    expect(walletMatch("")).toEqual({});
    expect(walletMatch(undefined)).toEqual({});
  });

  it("matches income and expense of the selected wallet by ObjectId", () => {
    const match = walletMatch(ID);
    expect(String(match.walletId)).toBe(ID);
    expect(typeof match.walletId).toBe("object");
  });

  it("ignores an id that is not an ObjectId", () => {
    expect(walletMatch("all")).toEqual({});
  });
});

describe("walletInOutMatch", () => {
  it("also matches transfers into and out of the selected wallet", () => {
    const match = walletInOutMatch(ID);
    expect(match.$or?.map((item) => Object.keys(item)[0])).toEqual([
      "walletId",
      "fromWalletId",
      "toWalletId",
    ]);
    expect(match.$or?.every((item) => String(Object.values(item)[0]) === ID)).toBe(
      true,
    );
  });

  it("matches everything when no wallet is selected", () => {
    expect(walletInOutMatch("")).toEqual({});
  });
});
