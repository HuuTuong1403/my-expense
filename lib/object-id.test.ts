import { describe, expect, it } from "vitest";
import { newObjectId } from "@/lib/object-id";

const NOW = Date.UTC(2026, 11, 31, 3, 0, 0);
const seconds = (id: string) => parseInt(id.slice(0, 8), 16);

describe("newObjectId", () => {
  it("looks like a MongoDB id made now", () => {
    const id = newObjectId(NOW);
    expect(id).toMatch(/^[0-9a-f]{24}$/);
    expect(seconds(id)).toBe(NOW / 1000);
  });

  it("is unique and grows, also within one second", () => {
    const ids = Array.from({ length: 2000 }, () => newObjectId(NOW));
    expect(new Set(ids).size).toBe(2000);
    expect([...ids].sort()).toEqual(ids);
  });

  it("comes after the last row, even with a slow clock", () => {
    const last = "6a00000fffffffffffffffff";
    expect(newObjectId(0, last) > last).toBe(true);
    const mine = newObjectId(NOW);
    expect(newObjectId(NOW, mine) > mine).toBe(true);
    expect(seconds(newObjectId(NOW, "000000010000000000000000"))).toBe(NOW / 1000);
  });

  it("stays valid after an id at the end of time", () => {
    expect(newObjectId(NOW, "f".repeat(24))).toMatch(/^[0-9a-f]{24}$/);
  });
});
