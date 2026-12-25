import { describe, expect, it } from "vitest";
import { appOrigin } from "@/lib/app-url";

describe("appOrigin", () => {
  it("prefers the production domain Vercel provides over AUTH_URL", () => {
    expect(
      appOrigin({
        VERCEL_PROJECT_PRODUCTION_URL: "so-thu-chi.vercel.app",
        AUTH_URL: "http://localhost:3000",
      }),
    ).toBe("https://so-thu-chi.vercel.app");
  });

  it("uses AUTH_URL without its trailing slash or path", () => {
    expect(appOrigin({ AUTH_URL: "https://example.com/" })).toBe("https://example.com");
    expect(appOrigin({ AUTH_URL: "https://example.com/api/auth" })).toBe("https://example.com");
  });

  it("falls back to localhost when AUTH_URL is missing or malformed", () => {
    expect(appOrigin({})).toBe("http://localhost:3000");
    expect(appOrigin({ AUTH_URL: "example" })).toBe("http://localhost:3000");
  });
});
