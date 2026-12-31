import { describe, expect, it } from "vitest";
import {
  addMember,
  memberNameErrors,
  memberRows,
  removeLastMember,
  removeMember,
  type MemberList,
} from "@/lib/group-form";

const list = (...names: string[]): MemberList => ({
  members: names.map((name, index) => ({ key: `k${index}`, name })),
  removed: [],
});
const names = ({ members }: MemberList) => members.map((member) => member.name);

describe("addMember, removeLastMember and removeMember", () => {
  const saved = (...people: string[]): MemberList => ({
    members: people.map((name) => ({ key: name, id: name, name })),
    removed: [],
  });

  it("adds an empty field at the end", () => {
    expect(names(addMember(list("An", "Bình"), "new"))).toEqual(["An", "Bình", ""]);
  });

  it("brings typed names back when the count goes down and up again", () => {
    let state = list("An", "Bình", "Hà", "Dũng");
    state = removeLastMember(removeLastMember(state));
    expect(names(state)).toEqual(["An", "Bình"]);
    state = addMember(addMember(addMember(state, "x"), "y"), "z");
    expect(names(state)).toEqual(["An", "Bình", "Hà", "Dũng", ""]);
  });

  it("brings the id back with a person taken off the end", () => {
    const state = addMember(removeLastMember(saved("An", "Bình", "Dũng")), "new");
    expect(state.members[2]).toEqual({ key: "Dũng", id: "Dũng", name: "Dũng" });
  });

  it("never brings back a person removed by name, so nobody inherits their id", () => {
    const state = addMember(removeMember(saved("An", "Bình", "Dũng"), 2), "new");
    expect(state.members[2]).toEqual({ key: "new", name: "" });
    expect(state.removed).toEqual([]);
  });

  it("gives an empty field after a removal by name in a full group", () => {
    const people = Array.from({ length: 20 }, (_, index) => `N${index}`);
    const state = addMember(removeMember(saved(...people), 5), "new");
    expect(state.members).toHaveLength(20);
    expect(state.members[19]).toEqual({ key: "new", name: "" });
    expect(state.members.some((member) => member.id === "N5")).toBe(false);
  });

  it("brings back only the people taken off the end when both ways are mixed", () => {
    let state = removeLastMember(saved("An", "Bình", "Hà", "Dũng", "Em"));
    state = removeMember(state, 2);
    state = removeLastMember(state);
    expect(names(state)).toEqual(["An", "Bình"]);
    state = addMember(addMember(addMember(state, "x"), "y"), "z");
    expect(names(state)).toEqual(["An", "Bình", "Dũng", "Em", ""]);
    expect(state.members.map((member) => member.id)).toEqual(["An", "Bình", "Dũng", "Em", undefined]);
  });

  it("forgets an empty new field", () => {
    const state = removeLastMember(list("An", "Bình", "  "));
    expect(state.removed).toEqual([]);
  });

  it("never removes the first person or goes below 2", () => {
    const three = list("An", "Bình", "Hà");
    expect(removeMember(three, 0)).toBe(three);
    const two = list("An", "Bình");
    expect(removeMember(two, 1)).toBe(two);
    expect(removeLastMember(two)).toBe(two);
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
