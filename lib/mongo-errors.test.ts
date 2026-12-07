import { describe, expect, it } from "vitest";
import { isDuplicateKeyError } from "@/lib/mongo-errors";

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
