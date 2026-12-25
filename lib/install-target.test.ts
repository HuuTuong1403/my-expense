import { describe, expect, it } from "vitest";
import { installTarget } from "@/lib/install-target";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0 Mobile/15E148 Safari/604.1";
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const ANDROID_FIREFOX = "Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0";

function target(userAgent: string, maxTouchPoints = 5, hasPrompt = false) {
  return installTarget({ userAgent, maxTouchPoints, hasPrompt });
}

describe("installTarget", () => {
  it("uses the browser's own dialog when it is offered", () => {
    expect(target(ANDROID_FIREFOX, 5, true)).toBe("prompt");
    expect(target(MAC_SAFARI, 0, true)).toBe("prompt");
  });

  it("shows the iPhone steps in every iPhone browser", () => {
    expect(target(IPHONE_SAFARI)).toBe("ios");
    expect(target(IPHONE_CHROME)).toBe("ios");
  });

  it("recognises an iPad that calls itself a Mac", () => {
    expect(target(MAC_SAFARI, 5)).toBe("ios");
    expect(target(MAC_SAFARI, 0)).toBe("manual");
  });

  it("falls back to general steps elsewhere", () => {
    expect(target(ANDROID_FIREFOX)).toBe("manual");
  });
});
