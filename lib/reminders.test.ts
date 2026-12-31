import { describe, expect, it } from "vitest";
import {
  buildMessage,
  dateReminder,
  debtReminderBody,
  reminderFor,
} from "@/lib/reminders";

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

describe("dateReminder", () => {
  it.each([
    ["the promised day", "2026-12-31", "2026-12-31", { period: "2026-12-31", kind: "due" }],
    ["the day after", "2026-12-30", "2026-12-31", { period: "2026-12-30", kind: "late" }],
    ["two days later", "2026-12-29", "2026-12-31", null],
    ["the day before", "2027-01-01", "2026-12-31", null],
    ["across the new year", "2026-12-31", "2027-01-01", { period: "2026-12-31", kind: "late" }],
  ])("%s", (_name, dueDate, today, expected) => {
    expect(dateReminder(dueDate, today)).toEqual(expected);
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

  it.each([
    ["lend", "Minh", "due", "Đến hẹn trả nợ", "Minh hẹn trả bạn hôm nay"],
    ["lend", "Minh", "late", "Quá hẹn trả nợ", "Minh hẹn trả bạn hôm qua"],
    ["borrow", "chị Hà", "due", "Đến hẹn trả nợ", "Bạn hẹn trả chị Hà hôm nay"],
    ["borrow", "chị Hà", "late", "Quá hẹn trả nợ", "Bạn hẹn trả chị Hà hôm qua"],
  ] as const)("words a %s debt with %s, %s", (direction, person, kind, title, body) => {
    const debt = {
      source: "debt",
      id: "c3",
      name: person,
      period: "2026-12-15",
      kind,
      body: debtReminderBody(direction, person, kind),
    } as const;
    expect(buildMessage([debt])).toEqual({ title, body, url: "/debts?confirm=c3" });
    expect(buildMessage([phone, debt]).body).toBe(`iPhone 17, ${person}`);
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
