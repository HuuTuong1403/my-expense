import { expect, it } from "vitest";
import { safeCallbackUrl, withCallbackUrl } from "@/lib/callback-url";

it.each([
  ["/installments?confirm=a1", "/installments?confirm=a1"],
  [null, "/"],
  ["", "/"],
  [undefined, "/"],
  // The same parameter twice in an address.
  [["/a", "/b"], "/"],
  ["/nhom/abc_DEF-123", "/nhom/abc_DEF-123"],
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

it("withCallbackUrl passes the address on between the auth pages", () => {
  expect(withCallbackUrl("/register", "/nhom/a?b=1&c=2")).toBe(
    "/register?callbackUrl=%2Fnhom%2Fa%3Fb%3D1%26c%3D2",
  );
  expect(withCallbackUrl("/login", "/")).toBe("/login");
});
