import { afterEach, describe, expect, it, vi } from "vitest";
import { sendNotification } from "web-push";
import { isPushEndpoint, sendPush, vapidConfig } from "@/lib/push";

// Nothing here may reach a push service.
vi.mock("web-push", () => ({ sendNotification: vi.fn() }));

it.each([
  ["https://fcm.googleapis.com/fcm/send/x", true],
  ["https://web.push.apple.com/x", true],
  ["https://updates.push.services.mozilla.com/wpush/v2/x", true],
  ["https://wns2-sg2p.notify.windows.com/w/?token=x", true],
  ["http://fcm.googleapis.com/x", false],
  ["https://fcm.googleapis.com.evil.com/x", false],
  ["https://evilpush.apple.com/x", false],
  ["https://user@fcm.googleapis.com/x", false],
  ["https://fcm.googleapis.com:8443/x", false],
  ["https://127.0.0.1/x", false],
  ["nope", false],
])("isPushEndpoint(%s)", (url, expected) => expect(isPushEndpoint(url)).toBe(expected));

it("has no config without both keys", () => {
  expect(vapidConfig({ VAPID_PUBLIC_KEY: "a" })).toBeNull();
  expect(
    vapidConfig({
      VAPID_PUBLIC_KEY: "a",
      VAPID_PRIVATE_KEY: "b",
      VAPID_SUBJECT: "https://app.example",
    }),
  ).toEqual({ publicKey: "a", privateKey: "b", subject: "https://app.example" });
});

it("uses the app origin as the default subject", () => {
  const env = { VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b", AUTH_URL: "https://app.example/x" };
  expect(vapidConfig(env)?.subject).toBe("https://app.example");
});

describe("sendPush", () => {
  const target = {
    endpoint: "https://fcm.googleapis.com/fcm/send/secret-address",
    keys: { p256dh: "p", auth: "a" },
  };
  const message = { title: "t", body: "b", url: "/" };
  const configure = () => {
    vi.stubEnv("VAPID_PUBLIC_KEY", "public");
    vi.stubEnv("VAPID_PRIVATE_KEY", "private");
    vi.stubEnv("VAPID_SUBJECT", "https://app.example");
  };
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.mocked(sendNotification).mockReset();
  });

  it("sends the message with its own VAPID details", async () => {
    configure();
    await expect(sendPush(target, message)).resolves.toBe("sent");
    expect(sendNotification).toHaveBeenCalledWith(target, JSON.stringify(message), {
      TTL: 86_400,
      timeout: 10_000,
      vapidDetails: { subject: "https://app.example", publicKey: "public", privateKey: "private" },
    });
  });

  it.each([404, 410])("reports %i as gone", async (statusCode) => {
    configure();
    vi.mocked(sendNotification).mockRejectedValue({ statusCode });
    await expect(sendPush(target, message)).resolves.toBe("gone");
  });

  it("reports other errors as failed without logging the endpoint", async () => {
    configure();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(sendNotification).mockRejectedValue(
      Object.assign(new Error("boom"), { statusCode: 500, endpoint: target.endpoint }),
    );
    await expect(sendPush(target, message)).resolves.toBe("failed");
    expect(log).toHaveBeenCalledWith("[push] send failed", 500);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-address");
  });

  it("gives up on a send that never settles", async () => {
    configure();
    vi.useFakeTimers();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let rejectLate: (error: Error) => void = () => {};
    vi.mocked(sendNotification).mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectLate = reject;
      }),
    );
    const result = vi.fn();
    void sendPush(target, message).then(result);

    await vi.advanceTimersByTimeAsync(9_999);
    expect(result).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(result).toHaveBeenCalledWith("failed");
    expect(log).toHaveBeenCalledWith("[push] send failed", "SEND_TIMEOUT");
    // A rejection arriving afterwards must not go unhandled (Vitest would fail the run).
    rejectLate(new Error("too late"));
    await vi.advanceTimersByTimeAsync(0);
  });

  it("clears its timer after a normal send", async () => {
    configure();
    vi.useFakeTimers();
    await expect(sendPush(target, message)).resolves.toBe("sent");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fails without sending when VAPID is not configured", async () => {
    vi.stubEnv("VAPID_PUBLIC_KEY", "");
    await expect(sendPush(target, message)).resolves.toBe("failed");
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
