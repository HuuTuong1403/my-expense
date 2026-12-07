import { describe, expect, it } from "vitest";
import { setVnDatePart } from "@/lib/date-range";

describe("setVnDatePart", () => {
  it("keeps the Vietnam time of a late-evening transaction", () => {
    // 2026-03-10 23:30 VN
    expect(
      setVnDatePart(new Date("2026-03-10T16:30:00Z"), "2026-04-01").toISOString(),
    ).toBe("2026-04-01T16:30:00.000Z");
  });

  it("keeps the Vietnam time of a just-after-midnight transaction", () => {
    // 2026-03-10 00:15 VN = 2026-03-09T17:15Z → 2026-04-01 00:15 VN
    expect(
      setVnDatePart(new Date("2026-03-09T17:15:00Z"), "2026-04-01").toISOString(),
    ).toBe("2026-03-31T17:15:00.000Z");
  });

  it("keeps seconds and milliseconds", () => {
    expect(
      setVnDatePart(new Date("2026-03-10T05:06:07.089Z"), "2026-12-31").toISOString(),
    ).toBe("2026-12-31T05:06:07.089Z");
  });
});
