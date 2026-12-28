import { expect, it } from "vitest";
import { pushState } from "@/lib/push-state";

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
