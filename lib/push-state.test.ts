import { expect, it } from "vitest";
import { matchesServerKey, pushState } from "@/lib/push-state";

const base = {
  configured: true,
  supported: true,
  ios: false,
  installed: false,
  permission: "default",
  registered: false,
} as const;

it.each([
  [{ configured: false }, "hidden"],
  [{ ios: true, supported: false }, "needs-install"],
  [{ ios: true, installed: true, supported: false }, "unsupported"],
  [{ supported: false }, "unsupported"],
  [{ permission: "denied" }, "denied"],
  [{}, "off"],
  [{ permission: "granted" }, "off"],
  [{ permission: "granted", registered: true }, "on"],
  // The permission was reset in the browser while the server row stayed.
  [{ registered: true }, "off"],
] as const)("%o → %s", (extra, expected) => {
  expect(pushState({ ...base, ...extra })).toBe(expected);
});

it("recognises a subscription made with the current server key", () => {
  // 0xfb 0xff encodes as "-_8": base64url, without padding.
  const key = new Uint8Array([0xfb, 0xff]).buffer;
  expect(matchesServerKey(key, "-_8")).toBe(true);
  expect(matchesServerKey(key, "-_8=")).toBe(true);
  expect(matchesServerKey(key, "-_9")).toBe(false);
  // Not every browser exposes the key.
  expect(matchesServerKey(null, "-_8")).toBe(true);
  expect(matchesServerKey(undefined, "-_8")).toBe(true);
});
