import { describe, expect, it } from "vitest";
import { resolveDefaultWallet } from "@/lib/default-wallet";

describe("resolveDefaultWallet", () => {
  it("prefers the wallet selected in the header", () => {
    expect(resolveDefaultWallet(["a", "b"], "b", "a")).toBe("b");
  });

  it("falls back to the last used wallet when 'all wallets' is selected", () => {
    expect(resolveDefaultWallet(["a", "b"], "", "b")).toBe("b");
  });

  it("ignores a last used wallet that no longer exists", () => {
    expect(resolveDefaultWallet(["a", "b"], "", "zzz")).toBe("a");
  });

  it("ignores a selected wallet that no longer exists", () => {
    expect(resolveDefaultWallet(["a", "b"], "zzz", null)).toBe("a");
  });

  it("returns empty when there are no wallets", () => {
    expect(resolveDefaultWallet([], "", null)).toBe("");
  });
});
