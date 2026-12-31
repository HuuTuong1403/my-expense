import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

// The cookie that remembers a device for the names it picked in groups. Only its
// SHA-256 is stored. The value is never logged.

const DEVICE_COOKIE = "group_device";
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;
/** 32 bytes in base64url. */
const FORMAT = /^[A-Za-z0-9_-]{43}$/;

export function newDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashDevice(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The cookie of this visitor; null when there is none or it is malformed. */
export async function readDeviceToken(): Promise<string | null> {
  const value = (await cookies()).get(DEVICE_COOKIE)?.value;
  return value && FORMAT.test(value) ? value : null;
}

/** Only in a Server Function: a page being rendered cannot set cookies. */
export async function saveDeviceToken(token: string): Promise<void> {
  (await cookies()).set(DEVICE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_SECONDS,
  });
}
