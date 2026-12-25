export interface RelyingParty {
  rpID: string;
  origin: string;
}

const LOCAL_HOST = /^(localhost|.+\.localhost|127\.0\.0\.1|\[::1\])$/;

function firstValue(value: string | null): string {
  return value?.split(",")[0]?.trim() ?? "";
}

/**
 * Domain the browser is actually on, taken from the request instead of
 * AUTH_URL: a passkey only works when rpID and origin match the page exactly,
 * so a missing or mistyped variable on the host would break it silently.
 */
export function relyingPartyFrom(headers: Headers): RelyingParty {
  const host = firstValue(headers.get("x-forwarded-host")) || firstValue(headers.get("host"));
  if (!host) {
    throw new Error("MISSING_HOST");
  }
  const { hostname } = new URL(`http://${host}`);
  const protocol =
    firstValue(headers.get("x-forwarded-proto")) || (LOCAL_HOST.test(hostname) ? "http" : "https");
  return { rpID: hostname, origin: new URL(`${protocol}://${host}`).origin };
}
