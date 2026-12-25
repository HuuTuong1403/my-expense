import { describe, expect, it } from "vitest";
import { formatDayLabel, formatWeekdayDate } from "@/lib/format";

describe("formatWeekdayDate", () => {
  it("formats a Vietnam date key", () => {
    expect(formatWeekdayDate("2026-12-07")).toContain("07/12/2026");
  });

  it("formats a full ISO timestamp in Vietnam time", () => {
    // 2026-12-07 23:30 in Vietnam.
    expect(formatWeekdayDate("2026-12-07T16:30:00.000Z")).toContain("07/12/2026");
  });
});

describe("formatDayLabel", () => {
  it("names the weekday and marks today", () => {
    expect(formatDayLabel("2026-12-25")).toBe("Thứ Sáu, 25/12");
    expect(formatDayLabel("2026-12-25", "2026-12-25")).toBe("Hôm nay, 25/12");
    expect(formatDayLabel("2026-12-24", "2026-12-25")).toBe("Thứ Năm, 24/12");
  });

  it("adds the year when it is not the current one", () => {
    expect(formatDayLabel("2025-01-05", "2026-12-25")).toBe("Chủ Nhật, 05/01/2025");
  });
});
