import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

// auth() wraps the handler; here the handler is called with the session set by hand.
vi.mock("@/auth", () => ({ auth: (handler: unknown) => handler }));

function visit(path: string, signedIn = false): string | null {
  const request = new NextRequest(`http://localhost${path}`);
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
