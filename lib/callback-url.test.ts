import { expect, it } from "vitest";
import { safeCallbackUrl } from "@/lib/callback-url";

it.each([
  ["/installments?confirm=a1", "/installments?confirm=a1"],
  [null, "/"],
  ["", "/"],
  ["https://evil.com", "/"],
  ["//evil.com", "/"],
  ["/\\evil.com", "/"],
  ["/\t/evil.com", "/"],
  ["javascript:alert(1)", "/"],
  // Dot segments resolve away and would leave "//evil.com".
  ["/.//evil.com", "/"],
  ["/a/..//evil.com", "/"],
])("safeCallbackUrl(%s)", (value, expected) => {
  expect(safeCallbackUrl(value)).toBe(expected);
});
