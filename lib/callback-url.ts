const BASE = "http://app.invalid";

/**
 * Where to go after login: only an address inside this app, otherwise the home
 * page. Takes a search parameter as it comes, which may be repeated or missing.
 */
export function safeCallbackUrl(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || !URL.canParse(value, BASE)) {
    return "/";
  }
  const { origin, pathname, search } = new URL(value, BASE);
  // "/.//host" resolves to the path "//host", which a browser reads as another site.
  if (origin !== BASE || pathname.startsWith("//")) {
    return "/";
  }
  return pathname + search;
}

/** An auth page that leads back to `callbackUrl`, which must be a safe one. */
export function withCallbackUrl(path: string, callbackUrl: string): string {
  return callbackUrl === "/" ? path : `${path}?callbackUrl=${encodeURIComponent(callbackUrl)}`;
}
