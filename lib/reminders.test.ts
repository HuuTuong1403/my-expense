import { describe, expect, it } from "vitest";
import { buildMessage, reminderFor } from "@/lib/reminders";

const monthly = { startDate: "2026-09-15", frequency: "month" as const };

describe("reminderFor", () => {
  it.each([
    ["due today", "2026-12-15", "2026-12-15", { period: "2026-12-15", kind: "due" }],
    ["due yesterday", "2026-12-15", "2026-12-16", { period: "2026-12-15", kind: "late" }],
    ["two days late", "2026-12-15", "2026-12-17", null],
    ["already handled", "2027-01-15", "2026-12-15", null],
    ["older periods waiting", "2026-10-15", "2026-12-15", { period: "2026-12-15", kind: "due" }],
  ])("%s", (_name, firstPending, today, expected) => {
    expect(reminderFor({ ...monthly, firstPending }, today)).toEqual(expected);
  });

  it("stops after the last period", () => {
    expect(
      reminderFor({ ...monthly, firstPending: "2026-12-15", lastDate: "2026-12-15" }, "2027-01-15"),
    ).toBeNull();
  });
});

const phone = {
  source: "installment",
  id: "a1",
  name: "iPhone 17",
  period: "2026-12-15",
  kind: "due",
  label: "kỳ 4/12",
} as const;
const rent = {
  source: "recurring",
  id: "b2",
  name: "Tiền nhà",
  period: "2026-12-15",
  kind: "due",
} as const;

describe("buildMessage", () => {
  it("names a single item and links to its confirmation", () => {
    expect(buildMessage([phone])).toEqual({
      title: "Đến hạn trả góp",
      body: "iPhone 17 · kỳ 4/12",
      url: "/installments?confirm=a1",
    });
    expect(buildMessage([{ ...phone, kind: "late" }]).title).toBe("Chưa xác nhận trả góp");
    expect(buildMessage([rent])).toEqual({
      title: "Khoản định kỳ đến hạn",
      body: "Tiền nhà",
      url: "/recurring?confirm=b2",
    });
    expect(buildMessage([{ ...rent, kind: "late" }]).title).toBe("Chưa xác nhận khoản định kỳ");
  });

  it("groups several items", () => {
    expect(buildMessage([phone, rent])).toEqual({
      title: "Có 2 khoản chờ xác nhận",
      body: "iPhone 17, Tiền nhà",
      url: "/",
    });
    const long = Array.from({ length: 10 }, () => ({ ...rent, name: "x".repeat(80) }));
    expect(buildMessage(long).body.length).toBeLessThanOrEqual(120);
    expect(buildMessage(long).body.endsWith("…")).toBe(true);
  });

  it("never splits an emoji when cutting", () => {
    // Both offsets, so one of them puts the cut in the middle of a surrogate pair.
    for (const prefix of ["", "a"]) {
      const items = [{ ...rent, name: prefix + "🏠".repeat(70) }, rent];
      const { body } = buildMessage(items);
      expect(body.length).toBeLessThanOrEqual(120);
      expect(body.endsWith("…")).toBe(true);
      // A lone surrogate has no URI encoding.
      expect(() => encodeURIComponent(body)).not.toThrow();
    }
  });
});
