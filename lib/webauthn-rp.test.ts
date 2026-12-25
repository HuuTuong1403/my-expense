import { describe, expect, it } from "vitest";
import { relyingPartyFrom } from "@/lib/webauthn-rp";

const from = (headers: Record<string, string>) => relyingPartyFrom(new Headers(headers));

describe("relyingPartyFrom", () => {
  it("uses the deployed domain behind Vercel's proxy", () => {
    expect(
      from({
        host: "so-thu-chi.vercel.app",
        "x-forwarded-host": "so-thu-chi.vercel.app",
        "x-forwarded-proto": "https",
      }),
    ).toEqual({ rpID: "so-thu-chi.vercel.app", origin: "https://so-thu-chi.vercel.app" });
  });

  it("keeps the port in the origin but not in the rpID", () => {
    expect(from({ host: "localhost:3000" })).toEqual({
      rpID: "localhost",
      origin: "http://localhost:3000",
    });
  });

  it("assumes https for a public host without a protocol header", () => {
    expect(from({ host: "example.com" }).origin).toBe("https://example.com");
  });

  it("takes the first value when proxies are chained", () => {
    expect(
      from({ host: "internal", "x-forwarded-host": "a.com, b.com", "x-forwarded-proto": "https,http" }),
    ).toEqual({ rpID: "a.com", origin: "https://a.com" });
  });

  it("rejects a request without a host", () => {
    expect(() => from({})).toThrow("MISSING_HOST");
  });
});
