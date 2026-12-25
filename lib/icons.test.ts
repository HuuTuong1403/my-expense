import * as Fa from "react-icons/fa";
import * as Hi from "react-icons/hi";
import * as Md from "react-icons/md";
import { describe, expect, it } from "vitest";
import { ICON_GROUPS } from "@/lib/icon-groups";
import { searchIcons } from "@/lib/icons";

const names = ICON_GROUPS.flatMap((group) => Object.keys(group.icons));

describe("ICON_GROUPS", () => {
  it("only lists icons that exist, each once", () => {
    const packs: Record<string, unknown> = { ...Md, ...Fa, ...Hi };
    expect(names.filter((name) => !packs[name])).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("searchIcons", () => {
  it("finds icons by Vietnamese words, with or without accents", () => {
    expect(searchIcons("cà phê")).toContain("MdLocalCafe");
    expect(searchIcons("ca phe")).toContain("MdLocalCafe");
    expect(searchIcons("tien dien")[0]).toBe("MdElectricalServices");
    expect(searchIcons("đổ xăng")).toContain("MdLocalGasStation");
  });

  it("matches whole words so short queries stay relevant", () => {
    expect(searchIcons("xe may")).toContain("MdTwoWheeler");
    expect(searchIcons("ga")).not.toContain("MdLocalGasStation");
  });

  it("still finds any icon by its English name", () => {
    expect(searchIcons("flight")).toContain("MdFlight");
    expect(searchIcons("rocket")).toContain("MdRocket");
  });

  it("returns nothing for an empty or unknown query", () => {
    expect(searchIcons("  ")).toEqual([]);
    expect(searchIcons("zzzzqq")).toEqual([]);
  });
});
