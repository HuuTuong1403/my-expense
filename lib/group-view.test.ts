import { describe, expect, it } from "vitest";
import { canWrite, linkScreen } from "@/lib/group-view";
import type { GroupSheet, GroupView } from "@/types";

const sheet = (role: GroupSheet["role"]) =>
  ({ state: "sheet", sheet: { role } as GroupSheet }) satisfies GroupView;
const pick: GroupView = { state: "pick", name: "Huế", members: [] };
const full: GroupView = { state: "full", name: "Huế", memberCount: 2 };

describe("canWrite", () => {
  it("is for the owner and people with a name", () => {
    expect([sheet("owner"), sheet("editor")].map(canWrite)).toEqual([true, true]);
    expect([sheet("reader"), pick, full, { state: "gone" } as const].map(canWrite)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("linkScreen", () => {
  it("names what is shown", () => {
    expect([pick, full, { state: "gone" } as const, sheet("editor")].map(linkScreen)).toEqual([
      "pick",
      "full",
      "gone",
      "editor",
    ]);
  });
});
