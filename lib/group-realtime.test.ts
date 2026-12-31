import { createHmac } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Rest } from "ably";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readVersion } from "@/lib/group-live";
import { announce, realtimeConfigured, realtimeToken } from "@/lib/group-realtime";

const env = { ABLY_API_KEY: "app.keyid:very-secret" };
const now = new Date("2026-12-31T03:00:00.500Z");

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

const token = (canEdit: boolean) =>
  realtimeToken({ channelKey: "chan-key", clientId: "m-1", canEdit, now }, env);

describe("realtimeConfigured", () => {
  it("needs a key name and a secret", () => {
    expect(realtimeConfigured(env)).toBe(true);
    for (const ABLY_API_KEY of [undefined, "", "app.keyid", "app.keyid:", ":secret"]) {
      expect(realtimeConfigured({ ABLY_API_KEY }), String(ABLY_API_KEY)).toBe(false);
    }
  });
});

describe("realtimeToken", () => {
  it("is an HS256 JWT of one hour for one client", () => {
    const [header, claims, signature] = token(false).split(".");
    expect(decode(header)).toEqual({ typ: "JWT", alg: "HS256", kid: "app.keyid" });
    const payload = decode(claims);
    expect(payload.iat).toBe(Math.floor(now.getTime() / 1000));
    expect(payload.exp - payload.iat).toBe(3600);
    expect(payload["x-ably-clientId"]).toBe("m-1");
    expect(signature).toBe(
      createHmac("sha256", "very-secret").update(`${header}.${claims}`).digest("base64url"),
    );
  });

  it("lets a reader listen, an editor also be present, and nobody publish", () => {
    const capability = (canEdit: boolean) =>
      JSON.parse(decode(token(canEdit).split(".")[1])["x-ably-capability"]);
    expect(capability(false)).toEqual({ "group:chan-key": ["subscribe"] });
    expect(capability(true)).toEqual({ "group:chan-key": ["subscribe", "presence"] });
    expect(JSON.stringify([capability(false), capability(true)])).not.toContain("publish");
  });

  it("does not carry the secret", () => {
    const claims = Buffer.from(token(true).split(".")[1], "base64url").toString("utf8");
    expect(claims).not.toContain("very-secret");
  });

  it("cannot be made without a key", () => {
    expect(() =>
      realtimeToken({ channelKey: "c", clientId: "m-1", canEdit: true, now }, {}),
    ).toThrow();
  });
});

describe("announce", () => {
  // A fake Ably on this machine; the real one is never called.
  let server: Server;
  let origin: string;
  let status = 201;
  let silent = false;
  let requests: { request: IncomingMessage; body: string }[] = [];

  beforeAll(async () => {
    server = createServer((request, response) => {
      let body = "";
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => {
        requests.push({ request, body });
        if (silent) return;
        response.writeHead(status).end("{}");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  beforeEach(() => {
    requests = [];
    status = 201;
    silent = false;
    vi.stubEnv("ABLY_API_KEY", env.ABLY_API_KEY);
    vi.stubEnv("ABLY_REST_URL", origin);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const logged = (spy: { mock: { calls: unknown[][] } }) => JSON.stringify(spy.mock.calls);

  it("publishes only the version to the encoded channel", async () => {
    await announce("chan/key", 7);
    expect(requests).toHaveLength(1);
    const [{ request, body }] = requests;
    expect(request.method).toBe("POST");
    expect(request.url).toBe("/channels/group%3Achan%2Fkey/messages?clientType=server");
    expect(request.headers.authorization).toBe(
      `Basic ${Buffer.from(env.ABLY_API_KEY).toString("base64")}`,
    );
    expect(request.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(body)).toEqual({ data: '{"version":7}', encoding: "json" });
  });

  it("reaches the listeners as an object", async () => {
    await announce("chan-key", 7);
    // What Ably passes on, read as its client library reads it.
    const message = await Rest.Message.fromEncoded(JSON.parse(requests[0].body));
    expect(readVersion(message.data)).toBe(7);
  });

  it("calls Ably by default", async () => {
    vi.stubEnv("ABLY_REST_URL", "");
    const fetch = vi.fn(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetch);
    await announce("k", 1);
    expect(String(fetch.mock.calls[0].at(0))).toBe(
      "https://main.realtime.ably.net/channels/group%3Ak/messages?clientType=server",
    );
  });

  it("sends nothing without a key", async () => {
    vi.stubEnv("ABLY_API_KEY", "");
    await announce("chan-key", 1);
    expect(requests).toHaveLength(0);
  });

  it("does not throw on a refusal, and logs neither channel nor key", async () => {
    status = 401;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(announce("chan-key", 1)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledTimes(1);
    expect(logged(log)).not.toMatch(/chan-key|very-secret|keyid/);
  });

  it("does not throw when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("cannot reach group:chan-key very-secret");
    }));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(announce("chan-key", 1)).resolves.toBeUndefined();
    expect(logged(log)).not.toMatch(/chan-key|very-secret/);
  });

  it("gives up after 3 seconds", async () => {
    silent = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const start = Date.now();
    await announce("chan-key", 1);
    const took = Date.now() - start;
    expect(took).toBeGreaterThanOrEqual(2_900);
    expect(took).toBeLessThan(4_500);
    expect(log).toHaveBeenCalledTimes(1);
  }, 10_000);
});
