import { describe, expect, it } from "vitest";
import { Schema } from "mongoose";
import { defineModel } from "@/lib/schema";

describe("defineModel", () => {
  it("re-registers the model when the schema changes (dev hot reload)", () => {
    defineModel("HotReloadDoc", new Schema({ receiptPath: String }));
    const next = defineModel("HotReloadDoc", new Schema({ receiptUrl: String }));
    expect(next.schema.path("receiptUrl")).toBeDefined();
    expect(next.schema.path("receiptPath")).toBeUndefined();
  });

  it("returns the same model when the schema is unchanged", () => {
    const schema = new Schema({ name: String });
    expect(defineModel("StableDoc", schema)).toBe(defineModel("StableDoc", schema));
  });
});
