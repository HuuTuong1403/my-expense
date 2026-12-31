import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

// auth() wraps the handler; here the handler is called with the session set by hand.
vi.mock("@/auth", () => ({ auth: (handler: unknown) => handler }));

function visit(
  path: string,
  signedIn = false,
  request = new NextRequest(`http://localhost${path}`),
): string | null {
  Object.assign(request, { auth: signedIn ? { user: { id: "u" } } : null });
  const handle = proxy as unknown as (request: NextRequest) => Response;
  return handle(request).headers.get("location");
}

describe("proxy and group links", () => {
  it("lets a group link through, signed in or not", () => {
    for (const signedIn of [false, true]) {
      expect(visit("/nhom/abc_DEF-123", signedIn)).toBeNull();
      expect(visit("/nhom/abc?x=1", signedIn)).toBeNull();
    }
  });

  it("opens no other path", () => {
    for (const path of ["/nhom", "/nhomx", "/nhomx/abc", "/groups", "/groups/nhom/abc"]) {
      expect(visit(path), path).toContain("/login?callbackUrl=");
    }
  });
});

describe("proxy and the owner's page without a login", () => {
  const post = (path: string, headers: Record<string, string>) =>
    visit(path, false, new NextRequest(`http://localhost${path}`, { method: "POST", headers }));

  it("lets its Server Functions answer that a login is needed", () => {
    expect(post("/groups/abc", { "next-action": "x" })).toBeNull();
  });

  it("opens nothing else", () => {
    expect(post("/groups/abc", {})).toContain("/login?callbackUrl=");
    expect(post("/groups", { "next-action": "x" })).toContain("/login?callbackUrl=");
    expect(post("/wallets", { "next-action": "x" })).toContain("/login?callbackUrl=");
    const get = new NextRequest("http://localhost/groups/abc", { headers: { "next-action": "x" } });
    expect(visit("/groups/abc", false, get)).toContain("/login?callbackUrl=");
  });
});

describe("proxy and signed-in visitors of the auth pages", () => {
  it("sends them to the page they came from, only inside the app", () => {
    const home = "http://localhost/";
    const cases = [
      ["/login", home],
      ["/login?callbackUrl=%2Fnhom%2Fabc", "http://localhost/nhom/abc"],
      ["/register?callbackUrl=%2Fnhom%2Fabc", "http://localhost/nhom/abc"],
      ["/login?callbackUrl=https%3A%2F%2Fevil.com", home],
      ["/login?callbackUrl=%2F%2Fevil.com", home],
    ];
    for (const [from, to] of cases) expect(visit(from, true), from).toBe(to);
  });
});
