import { sendNotification } from "web-push";
import { appOrigin } from "@/lib/app-url";
import type { PushMessage } from "@/lib/reminders";

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export type SendResult = "sent" | "gone" | "failed";

type Env = Record<string, string | undefined>;

const SEND_LIMIT_MS = 10_000;
const PUSH_HOST = "fcm.googleapis.com";
const PUSH_HOST_SUFFIXES = [
  ".push.apple.com",
  ".push.services.mozilla.com",
  ".notify.windows.com",
];

/** Null when push is not configured. */
export function vapidConfig(env: Env = process.env) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return null;
  }
  return {
    subject: env.VAPID_SUBJECT || appOrigin(env),
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
  };
}

/**
 * The browser supplies the endpoint, so only the known push services are
 * accepted: otherwise the server could be made to call any address.
 */
export function isPushEndpoint(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const { protocol, hostname, port, username, password } = new URL(value);
  return (
    protocol === "https:" &&
    !port &&
    !username &&
    !password &&
    (hostname === PUSH_HOST || PUSH_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix)))
  );
}

/**
 * A wall-clock limit on one send. web-push's `timeout` only covers an idle
 * socket, and its promise never settles if the connection drops after the
 * response headers or the body trickles in.
 */
async function withinSendLimit(sending: Promise<unknown>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error("Send timed out"), { code: "SEND_TIMEOUT" })),
      SEND_LIMIT_MS,
    );
  });
  try {
    // race() also handles a rejection that arrives after the limit.
    await Promise.race([sending, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** Never throws. The endpoint is a secret address and is never logged. */
export async function sendPush(target: PushTarget, message: PushMessage): Promise<SendResult> {
  const vapidDetails = vapidConfig();
  if (!vapidDetails) {
    return "failed";
  }
  try {
    await withinSendLimit(
      sendNotification(target, JSON.stringify(message), {
        TTL: 86_400,
        timeout: SEND_LIMIT_MS,
        vapidDetails,
      }),
    );
    return "sent";
  } catch (error) {
    const { statusCode, code, name } = error as {
      statusCode?: number;
      code?: string;
      name?: string;
    };
    if (statusCode === 404 || statusCode === 410) {
      return "gone";
    }
    console.error("[push] send failed", statusCode ?? code ?? name);
    return "failed";
  }
}
