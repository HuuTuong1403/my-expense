import { describe, expect, it } from "vitest";
import { formatWeekdayDate } from "@/lib/format";

describe("formatWeekdayDate", () => {
  it("formats a Vietnam date key", () => {
    expect(formatWeekdayDate("2026-12-07")).toContain("07/12/2026");
  });

  it("formats a full ISO timestamp in Vietnam time", () => {
    // 2026-12-07 23:30 in Vietnam.
    expect(formatWeekdayDate("2026-12-07T16:30:00.000Z")).toContain("07/12/2026");
  });
});
