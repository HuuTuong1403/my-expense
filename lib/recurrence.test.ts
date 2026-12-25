import { describe, expect, it } from "vitest";
import {
  describeSchedule,
  dueDates,
  firstOnOrAfter,
  monthlyEquivalent,
  nextAfter,
  occurredAtOf,
  occurrence,
} from "@/lib/recurrence";

describe("occurrence", () => {
  it("clamps to month end without drifting from the anchor day", () => {
    expect([1, 2, 3].map((n) => occurrence("2027-01-31", "month", n))).toEqual([
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);
  });

  it("crosses the year boundary", () => {
    expect(occurrence("2026-12-15", "month", 1)).toBe("2027-01-15");
    expect(occurrence("2026-12-28", "week", 1)).toBe("2027-01-04");
  });

  it("returns to Feb 29 in leap years", () => {
    expect([1, 4].map((n) => occurrence("2028-02-29", "year", n))).toEqual([
      "2029-02-28",
      "2032-02-29",
    ]);
  });
});

describe("nextAfter and firstOnOrAfter", () => {
  it("moves strictly past the date", () => {
    expect(nextAfter("2027-01-31", "month", "2027-02-28")).toBe("2027-03-31");
    expect(nextAfter("2026-12-28", "week", "2026-12-28")).toBe("2027-01-04");
    expect(nextAfter("2028-02-29", "year", "2029-02-28")).toBe("2030-02-28");
    expect(nextAfter("2026-01-31", "month", "2026-12-30")).toBe("2026-12-31");
  });

  it("keeps an occurrence that falls on the date", () => {
    expect(firstOnOrAfter("2027-01-31", "month", "2027-02-28")).toBe("2027-02-28");
  });

  it("never returns a day before the anchor", () => {
    expect(firstOnOrAfter("2027-01-31", "month", "2026-12-25")).toBe("2027-01-31");
  });
});

describe("dueDates", () => {
  const rent = { startDate: "2026-10-01", nextDate: "2026-10-01", frequency: "month" as const };

  it("lists every missed period including today", () => {
    expect(dueDates(rent, "2026-12-01")).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
  });

  it("is empty before the next date", () => {
    expect(dueDates(rent, "2026-09-30")).toEqual([]);
  });

  it("caps one run at 60 periods, or at the given limit", () => {
    const old = { startDate: "2020-01-01", nextDate: "2020-01-01", frequency: "week" as const };
    expect(dueDates(old, "2026-12-25")).toHaveLength(60);
    expect(dueDates(rent, "2026-12-01", 2)).toEqual(["2026-10-01", "2026-11-01"]);
  });
});

describe("monthlyEquivalent", () => {
  it("converts weekly and yearly amounts to whole dong per month", () => {
    expect(monthlyEquivalent(120_000, "week")).toBe(520_000);
    expect(monthlyEquivalent(1_000_000, "year")).toBe(83_333);
    expect(monthlyEquivalent(500_000, "month")).toBe(500_000);
  });
});

describe("describeSchedule", () => {
  it.each([
    ["month", "2027-01-01", "Ghi vào ngày 1 hằng tháng"],
    ["month", "2027-01-31", "Ghi vào ngày 31 hằng tháng, tháng thiếu ngày sẽ ghi vào ngày cuối tháng"],
    ["week", "2026-12-25", "Ghi vào thứ Sáu hằng tuần"],
    ["week", "2026-12-27", "Ghi vào Chủ nhật hằng tuần"],
    ["year", "2026-12-25", "Ghi vào ngày 25/12 hằng năm"],
  ] as const)("%s from %s", (frequency, date, text) => {
    expect(describeSchedule(frequency, date)).toBe(text);
  });
});

describe("occurredAtOf", () => {
  it("is 08:00 in Vietnam", () => {
    expect(occurredAtOf("2027-01-01").toISOString()).toBe("2027-01-01T01:00:00.000Z");
  });
});
