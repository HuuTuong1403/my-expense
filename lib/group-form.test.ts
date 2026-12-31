import { describe, expect, it } from "vitest";
import {
  addMember,
  memberNameErrors,
  memberRows,
  removeMember,
  type MemberList,
} from "@/lib/group-form";

const list = (...names: string[]): MemberList => ({
  members: names.map((name, index) => ({ key: `k${index}`, name })),
  removed: [],
});
const names = ({ members }: MemberList) => members.map((member) => member.name);

describe("addMember and removeMember", () => {
  it("adds an empty field at the end", () => {
    expect(names(addMember(list("An", "Bình"), "new"))).toEqual(["An", "Bình", ""]);
  });

  it("brings typed names back when the count goes down and up again", () => {
    let state = list("An", "Bình", "Hà", "Dũng");
    state = removeMember(removeMember(state, 3), 2);
    expect(names(state)).toEqual(["An", "Bình"]);
    state = addMember(addMember(addMember(state, "x"), "y"), "z");
    expect(names(state)).toEqual(["An", "Bình", "Hà", "Dũng", ""]);
  });

  it("keeps the id of a removed person", () => {
    const state: MemberList = {
      members: [{ key: "a", name: "An" }, { key: "b", name: "Bình" }, { key: "c", id: "c", name: "" }],
      removed: [],
    };
    expect(addMember(removeMember(state, 2), "x").members[2]).toEqual({ key: "c", id: "c", name: "" });
  });

  it("forgets an empty new field", () => {
    const state = removeMember(list("An", "Bình", "  "), 2);
    expect(state.removed).toEqual([]);
  });

  it("never removes the first person or goes below 2", () => {
    const three = list("An", "Bình", "Hà");
    expect(removeMember(three, 0)).toBe(three);
    const two = list("An", "Bình");
    expect(removeMember(two, 1)).toBe(two);
  });

  it("stops at 20", () => {
    const full = list(...Array.from({ length: 20 }, (_, index) => `N${index}`));
    expect(addMember(full, "x")).toBe(full);
  });
});

describe("memberNameErrors", () => {
  it("marks empty names", () => {
    expect(memberNameErrors(["An", "  "])).toEqual([null, "empty"]);
  });

  it("marks the later of two names that are the same person", () => {
    expect(memberNameErrors(["Bình  An", "Hà", " bình an "])).toEqual([null, null, "duplicate"]);
  });

  it("tells accents apart", () => {
    expect(memberNameErrors(["Ha", "Hà"])).toEqual([null, null]);
  });
});

describe("memberRows", () => {
  it("counts rows a person paid or has a typed cell in, also a typed 0", () => {
    const rows: { payer: string | null; shares: Record<string, number> }[] = [
      { payer: "a", shares: {} },
      { payer: "fund", shares: { a: 0 } },
      { payer: "b", shares: { b: 5 } },
      { payer: null, shares: {} },
    ];
    expect(memberRows(rows, "a")).toBe(2);
    expect(memberRows(rows, "c")).toBe(0);
  });
});
