import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { logoutAction } from "@/actions/auth";
import { auth, signOut } from "@/auth";
import { PushSubscription } from "@/models/push-subscription";
import { seed, startDb, stopDb } from "./setup";

vi.mock("@/auth", () => ({ auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next-auth", () => ({ AuthError: class extends Error {} }));
// Nothing here may reach a push service.
vi.mock("web-push", () => ({ sendNotification: vi.fn() }));

const keys = { p256dh: "A".repeat(87), auth: "B".repeat(22) };
const endpointOf = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;
const endpoints = () => PushSubscription.distinct("endpoint");

const addDevice = (userId: string, name: string) =>
  PushSubscription.create({ userId, endpoint: endpointOf(name), keys });

let userId: string;
let otherId: string;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  userId = (await seed()).userId;
  otherId = (await seed()).userId;
  vi.mocked(auth as unknown as () => Promise<unknown>).mockResolvedValue({ user: { id: userId } });
  await addDevice(userId, "phone");
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.mocked(signOut).mockReset();
  await PushSubscription.deleteMany({});
});

it("removes only this device, then signs out", async () => {
  await addDevice(userId, "laptop");
  vi.mocked(signOut).mockImplementation(async () => {
    expect(await endpoints()).toEqual([endpointOf("laptop")]);
  });

  expect(await logoutAction(endpointOf("phone"))).toEqual({ success: true });
  expect(signOut).toHaveBeenCalledExactlyOnceWith({ redirect: false });
});

it("keeps the device of another user", async () => {
  await addDevice(otherId, "tablet");
  await logoutAction(endpointOf("tablet"));
  expect((await endpoints()).sort()).toEqual([endpointOf("phone"), endpointOf("tablet")]);
  expect(signOut).toHaveBeenCalledTimes(1);
});

it.each([undefined, "x".repeat(3000), { $ne: null }])(
  "signs out without a usable endpoint (case %#)",
  async (endpoint) => {
    await logoutAction(endpoint as string);
    expect(await endpoints()).toEqual([endpointOf("phone")]);
    expect(signOut).toHaveBeenCalledTimes(1);
  },
);

it("signs out after 3 seconds when the removal hangs", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(PushSubscription, "deleteOne").mockReturnValue(new Promise(() => {}) as never);

  const start = performance.now();
  expect(await logoutAction(endpointOf("phone"))).toEqual({ success: true });
  const elapsed = performance.now() - start;

  expect(elapsed).toBeGreaterThan(2_900);
  expect(elapsed).toBeLessThan(4_000);
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledTimes(1);
});

it("signs out when the removal fails and never logs the endpoint", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(PushSubscription, "deleteOne").mockImplementation((() =>
    Promise.reject(new Error(endpointOf("phone")))) as never);

  await logoutAction(endpointOf("phone"));
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledTimes(1);
  expect(log.mock.calls.flat().map(String).join()).not.toContain("fcm.googleapis.com");
});
