const BASE = "http://app.invalid";

/** Where to go after login: only an address inside this app, otherwise the home page. */
export function safeCallbackUrl(value: string | null): string {
  if (!value?.startsWith("/") || !URL.canParse(value, BASE)) {
    return "/";
  }
  const { origin, pathname, search } = new URL(value, BASE);
  // "/.//host" resolves to the path "//host", which a browser reads as another site.
  if (origin !== BASE || pathname.startsWith("//")) {
    return "/";
  }
  return pathname + search;
}
