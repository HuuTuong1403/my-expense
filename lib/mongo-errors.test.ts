import { describe, expect, it } from "vitest";
import { isDuplicateKeyError, upsertWithDuplicateRetry } from "@/lib/mongo-errors";

describe("isDuplicateKeyError", () => {
  it("recognizes MongoDB duplicate key errors", () => {
    expect(isDuplicateKeyError({ code: 11000 })).toBe(true);
  });

  it("ignores other errors and non-errors", () => {
    expect(isDuplicateKeyError({ code: 11001 })).toBe(false);
    expect(isDuplicateKeyError(new Error("x"))).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
  });
});

describe("upsertWithDuplicateRetry", () => {
  it("retries once when a concurrent first insert wins the race", async () => {
    let calls = 0;
    const result = await upsertWithDuplicateRetry(async () => {
      calls += 1;
      if (calls === 1) throw { code: 11000 };
      return "reserved";
    });
    expect(result).toBe("reserved");
    expect(calls).toBe(2);
  });

  it("rethrows the duplicate key error when the retry collides too", async () => {
    let calls = 0;
    await expect(
      upsertWithDuplicateRetry(async () => {
        calls += 1;
        throw { code: 11000 };
      }),
    ).rejects.toEqual({ code: 11000 });
    expect(calls).toBe(2);
  });

  it("does not retry other errors", async () => {
    let calls = 0;
    await expect(
      upsertWithDuplicateRetry(async () => {
        calls += 1;
        throw new Error("network");
      }),
    ).rejects.toThrow("network");
    expect(calls).toBe(1);
  });
});
