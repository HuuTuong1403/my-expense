import { createHmac } from "node:crypto";

// Server side of the realtime channel (Ably). Clients may listen and, when they
// can edit, be present; only the server publishes, and only a version number.
// The key, the channel key and the tokens are never logged.

type Env = Record<string, string | undefined>;

const TOKEN_SECONDS = 60 * 60;
const PUBLISH_LIMIT_MS = 3_000;
const REST_ORIGIN = "https://main.realtime.ably.net";

/** ABLY_API_KEY is "<key name>:<secret>". */
function apiKey(env: Env) {
  const value = env.ABLY_API_KEY ?? "";
  const colon = value.indexOf(":");
  if (colon < 1 || colon === value.length - 1) return null;
  return { value, name: value.slice(0, colon), secret: value.slice(colon + 1) };
}

export function channelName(channelKey: string): string {
  return `group:${channelKey}`;
}

export function realtimeConfigured(env: Env = process.env): boolean {
  return apiKey(env) !== null;
}

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Everyone is shown to the others; only the server sends messages. */
const OPERATIONS = ["subscribe", "presence"];

/** An Ably JWT: HS256, one hour, one channel. */
export function realtimeToken(
  input: { channelKey: string; clientId: string; now: Date },
  env: Env = process.env,
): string {
  const key = apiKey(env);
  if (!key) throw new Error("REALTIME_NOT_CONFIGURED");
  const issuedAt = Math.floor(input.now.getTime() / 1000);
  const body = `${encode({ typ: "JWT", alg: "HS256", kid: key.name })}.${encode({
    iat: issuedAt,
    exp: issuedAt + TOKEN_SECONDS,
    "x-ably-capability": JSON.stringify({ [channelName(input.channelKey)]: OPERATIONS }),
    "x-ably-clientId": input.clientId,
  })}`;
  return `${body}.${createHmac("sha256", key.secret).update(body).digest("base64url")}`;
}

/** Tells the open pages to reload. Never throws: the write is already done. */
export async function announce(channelKey: string, version: number): Promise<void> {
  const key = apiKey(process.env);
  if (!key) return;
  try {
    // ABLY_REST_URL is for tests only, to point at a local fake.
    const url = new URL(
      `/channels/${encodeURIComponent(channelName(channelKey))}/messages?clientType=server`,
      process.env.ABLY_REST_URL || REST_ORIGIN,
    );
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(key.value).toString("base64")}`,
        "Content-Type": "application/json",
      },
      // Marked as JSON text, which the client library turns back into an object.
      body: JSON.stringify({ data: JSON.stringify({ version }), encoding: "json" }),
      signal: AbortSignal.timeout(PUBLISH_LIMIT_MS),
    });
    if (!response.ok) console.error("[realtime] announce failed", response.status);
  } catch (error) {
    // Only the name: a message may quote the address.
    console.error("[realtime] announce failed", error instanceof Error ? error.name : "unknown");
  }
}
