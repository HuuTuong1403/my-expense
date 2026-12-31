import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { safeCallbackUrl } from "@/lib/callback-url";

const AUTH_PATHS = ["/login", "/register", "/forgot-password", "/reset-password"];

export const proxy = auth((request) => {
  const { nextUrl } = request;
  const isLoggedIn = Boolean(request.auth);
  const pathname = nextUrl.pathname;
  const isAuthPath = AUTH_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next();
  }

  // A group opened from its link: no account is needed.
  if (pathname.startsWith("/nhom/")) {
    return NextResponse.next();
  }

  if (isAuthPath) {
    if (isLoggedIn) {
      return NextResponse.redirect(
        new URL(safeCallbackUrl(nextUrl.searchParams.get("callbackUrl")), nextUrl)
      );
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // The Server Functions of an open group page answer for themselves that the
  // login ran out. Redirected, they would fail like a lost connection.
  const isGroupAction =
    request.method === "POST" &&
    request.headers.has("next-action") &&
    pathname.startsWith("/groups/");

  if (!isLoggedIn && !isGroupAction) {
    const loginUrl = new URL("/login", nextUrl);
    loginUrl.searchParams.set("callbackUrl", pathname + nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

export default proxy;
