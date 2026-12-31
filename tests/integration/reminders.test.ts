import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sendNotification } from "web-push";
import {
  getPushStatusAction,
  removePushSubscriptionAction,
  savePushSubscriptionAction,
} from "@/actions/push";
import { GET } from "@/app/api/cron/reminders/route";
import { auth } from "@/auth";
import { toVnDateKey } from "@/lib/date-range";
import type { PushTarget, SendResult } from "@/lib/push";
import { sendReminders } from "@/lib/reminder-runner";
import type { PushMessage } from "@/lib/reminders";
import { Debt } from "@/models/debt";
import { Installment } from "@/models/installment";
import { PushSubscription } from "@/models/push-subscription";
import { RecurringRule } from "@/models/recurring-rule";
import { ReminderLog } from "@/models/reminder-log";
import { createInstallment, createRule, seed, startDb, stopDb } from "./setup";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
// Nothing here may reach a push service.
vi.mock("web-push", () => ({ sendNotification: vi.fn() }));

const DUE = "2026-12-15";
const keys = { p256dh: "A".repeat(87), auth: "B".repeat(22) };
const endpointOf = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;

const signIn = (userId: string) =>
  vi.mocked(auth as unknown as () => Promise<unknown>).mockResolvedValue({ user: { id: userId } });

type Send = (target: PushTarget, message: PushMessage) => Promise<SendResult>;

const sender = (result: SendResult = "sent") => vi.fn<Send>(async () => result);

const run = (send: ReturnType<typeof sender>, today = DUE, deadline = Infinity) =>
  sendReminders({ today, deadline, send });

const addDevice = (userId: string, name: string) =>
  PushSubscription.create({ userId, endpoint: endpointOf(name), keys });

/** 500.000 lent to Minh, promised back on 2026-12-15. */
const createDebt = (userId: string, extra: Record<string, unknown> = {}) =>
  Debt.create({
    userId,
    direction: "lend",
    person: "Minh",
    amount: 500_000,
    date: "2026-12-01",
    dueDate: DUE,
    note: "Tiền ăn trưa",
    ...extra,
  });

/** A user with the sample installment (period 4 due on 2026-12-15) and one device. */
async function subscriber(device = "phone") {
  const owner = await seed();
  const plan = await createInstallment(owner);
  await addDevice(owner.userId, device);
  return { ...owner, planId: String(plan._id) };
}

beforeAll(startDb);
afterAll(stopDb);
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await Promise.all(
    [Debt, Installment, RecurringRule, PushSubscription, ReminderLog].map((model) =>
      (model as mongoose.Model<unknown>).deleteMany({}),
    ),
  );
});

describe("sendReminders", () => {
  it("sends each period once, also when two runs overlap", async () => {
    const owner = await subscriber();
    const send = sender();

    expect(await run(send)).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      { endpoint: endpointOf("phone"), keys },
      {
        title: "Đến hạn trả góp",
        body: "iPhone 17 · kỳ 4/12",
        url: `/installments?confirm=${owner.planId}`,
      },
    );
    await run(send);
    expect(send).toHaveBeenCalledTimes(1);

    await Promise.all([run(send, "2027-01-15"), run(send, "2027-01-15")]);
    expect(send).toHaveBeenCalledTimes(2);
    // Period 4 is still unpaid, but the reminder is about the one now due.
    expect(send.mock.calls[1][1].body).toBe("iPhone 17 · kỳ 5/12");
  });

  it("reminds again the next day, then stops", async () => {
    await subscriber();
    const send = sender();

    await run(send);
    await run(send, "2026-12-16");
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][1].title).toBe("Chưa xác nhận trả góp");
    await run(send, "2026-12-17");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("says nothing about a confirmed period", async () => {
    const owner = await subscriber();
    await Installment.updateOne({ _id: owner.planId }, { paidCount: 4 });
    const send = sender();

    await run(send, "2026-12-16");
    expect(send).not.toHaveBeenCalled();
  });

  it("groups everything waiting into one notification", async () => {
    const owner = await subscriber();
    await createRule(owner, { startDate: "2026-10-15", nextDate: DUE, mode: "confirm" });
    const send = sender();

    await run(send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1]).toEqual({
      title: "Có 2 khoản chờ xác nhận",
      body: "iPhone 17, Tiền nhà",
      url: "/",
    });
  });

  it("reminds about a debt once on the promised date and once the day after", async () => {
    const owner = await seed();
    await addDevice(owner.userId, "phone");
    const debt = await createDebt(owner.userId);
    const send = sender();

    await run(send);
    await run(send);
    expect(send).toHaveBeenCalledTimes(1);
    // Exact, so neither the amount nor the note can slip in.
    expect(send.mock.calls[0][1]).toEqual({
      title: "Đến hẹn trả nợ",
      body: "Minh hẹn trả bạn hôm nay",
      url: `/debts?confirm=${debt._id}`,
    });

    await run(send, "2026-12-16");
    await run(send, "2026-12-16");
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][1].body).toBe("Minh hẹn trả bạn hôm qua");
    await run(send, "2026-12-17");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("lists a debt after installments and rules", async () => {
    const owner = await subscriber();
    await createDebt(owner.userId, { direction: "borrow", person: "chị Hà" });
    await createRule(owner, { startDate: "2026-10-15", nextDate: DUE, mode: "confirm" });
    const send = sender();

    await run(send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1]).toEqual({
      title: "Có 3 khoản chờ xác nhận",
      body: "iPhone 17, Tiền nhà, chị Hà",
      url: "/",
    });
  });

  it("skips settled debts and debts without a promised date", async () => {
    const owner = await seed();
    await addDevice(owner.userId, "phone");
    await createDebt(owner.userId, { status: "settled" });
    await createDebt(owner.userId, { dueDate: null });
    const send = sender();

    await run(send);
    expect(send).not.toHaveBeenCalled();
    expect(await ReminderLog.countDocuments()).toBe(0);
  });

  it("skips automatic rules, paused rules and completed installments", async () => {
    const owner = await seed();
    await addDevice(owner.userId, "phone");
    await createRule(owner, { startDate: "2026-10-15", nextDate: DUE });
    await createRule(owner, {
      startDate: "2026-10-15",
      nextDate: DUE,
      mode: "confirm",
      status: "paused",
    });
    await createInstallment(owner, { status: "completed" });
    const send = sender();

    await run(send);
    expect(send).not.toHaveBeenCalled();
    expect(await ReminderLog.countDocuments()).toBe(0);
  });

  it("logs nothing until the user has a device", async () => {
    const owner = await seed();
    await createInstallment(owner);
    const send = sender();

    await run(send);
    expect(send).not.toHaveBeenCalled();
    expect(await ReminderLog.countDocuments()).toBe(0);

    await addDevice(owner.userId, "phone");
    await run(send);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("drops a device the push service no longer knows", async () => {
    const owner = await subscriber();
    await addDevice(owner.userId, "laptop");
    const send = vi.fn<Send>(async (target) =>
      target.endpoint === endpointOf("phone") ? "gone" : "sent",
    );

    expect(await run(send)).toEqual({ sent: 1, removed: 1, failed: 0 });
    expect(await PushSubscription.distinct("endpoint")).toEqual([endpointOf("laptop")]);
  });

  it("keeps going when one device fails", async () => {
    await subscriber("broken");
    await subscriber("working");
    const send = vi.fn<Send>(async (target) => {
      if (target.endpoint === endpointOf("broken")) {
        throw new Error("network");
      }
      return "sent";
    });

    expect(await run(send)).toEqual({ sent: 1, removed: 0, failed: 1 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(await PushSubscription.countDocuments()).toBe(2);
  });

  it("sends what was claimed when a later claim fails", async () => {
    const owner = await subscriber();
    await createRule(owner, { startDate: "2026-10-15", nextDate: DUE, mode: "confirm" });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const create = ReminderLog.create.bind(ReminderLog) as (doc: unknown) => Promise<unknown>;
    vi.spyOn(ReminderLog as unknown as { create: typeof create }, "create")
      .mockImplementationOnce(create)
      .mockRejectedValueOnce(new Error("write failed"));
    const send = sender();

    expect(await run(send)).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(send.mock.calls[0][1].body).toBe("iPhone 17 · kỳ 4/12");
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("does nothing once out of time", async () => {
    await subscriber();
    const send = sender();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await run(send, DUE, 0);
    expect(warn).toHaveBeenCalledWith("[reminders] out of time, users left:", 1);
    expect(send).not.toHaveBeenCalled();
    expect(await ReminderLog.countDocuments()).toBe(0);
  });
});

describe("push actions", () => {
  const save = (name: string) => savePushSubscriptionAction({ endpoint: endpointOf(name), keys });
  const configure = () => {
    vi.stubEnv("VAPID_PUBLIC_KEY", "public");
    vi.stubEnv("VAPID_PRIVATE_KEY", "private");
    vi.stubEnv("VAPID_SUBJECT", "https://app.example");
  };

  it("reports whether push is configured and this device registered", async () => {
    const owner = await seed();
    signIn(owner.userId);
    vi.stubEnv("VAPID_PUBLIC_KEY", "");
    expect(await getPushStatusAction()).toEqual({
      success: true,
      data: { publicKey: null, registered: false },
    });
    expect(await save("phone")).toEqual({
      success: false,
      error: "Thông báo chưa được cấu hình",
    });

    configure();
    expect((await save("phone")).success).toBe(true);
    expect(await getPushStatusAction(endpointOf("phone"))).toEqual({
      success: true,
      data: { publicKey: "public", registered: true },
    });
    signIn((await seed()).userId);
    expect(await getPushStatusAction(endpointOf("phone"))).toEqual({
      success: true,
      data: { publicKey: "public", registered: false },
    });
  });

  it("moves a device to the user who saves it last", async () => {
    configure();
    const first = await seed();
    const second = await seed();
    await createInstallment(first);
    signIn(first.userId);
    await save("shared");
    signIn(second.userId);
    await save("shared");

    const rows = await PushSubscription.find().lean();
    expect(rows.map((row) => String(row.userId))).toEqual([second.userId]);
    const send = sender();
    await run(send);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects unknown hosts and malformed keys", async () => {
    configure();
    signIn((await seed()).userId);
    const foreign = await savePushSubscriptionAction({ endpoint: "https://evil.com/x", keys });
    expect(foreign.success).toBe(false);
    expect(JSON.stringify(foreign)).not.toContain("evil.com");
    for (const bad of [
      { ...keys, p256dh: "short" },
      { ...keys, auth: "!".repeat(22) },
    ]) {
      const result = await savePushSubscriptionAction({ endpoint: endpointOf("x"), keys: bad });
      expect(result.success).toBe(false);
    }
    expect(await PushSubscription.countDocuments()).toBe(0);
  });

  it("keeps the ten newest devices", async () => {
    configure();
    const owner = await seed();
    signIn(owner.userId);
    for (let index = 1; index <= 11; index += 1) {
      await save(`device-${index}`);
    }

    const endpoints = await PushSubscription.distinct("endpoint", { userId: owner.userId });
    expect(endpoints).toHaveLength(10);
    expect(endpoints).not.toContain(endpointOf("device-1"));
  });

  it("removes only the caller's own device", async () => {
    configure();
    const owner = await seed();
    signIn(owner.userId);
    await save("phone");

    signIn((await seed()).userId);
    await removePushSubscriptionAction({ endpoint: endpointOf("phone") });
    expect(await PushSubscription.countDocuments()).toBe(1);

    signIn(owner.userId);
    await removePushSubscriptionAction({ endpoint: endpointOf("phone") });
    expect(await PushSubscription.countDocuments()).toBe(0);
  });
});

describe("GET /api/cron/reminders", () => {
  const secret = "test-only-secret-1234";
  const call = (authorization?: string) =>
    GET(
      new Request("http://localhost/api/cron/reminders", {
        headers: authorization ? { authorization } : {},
      }),
    );

  it("401 without the right secret", async () => {
    vi.stubEnv("CRON_SECRET", undefined);
    expect((await call("Bearer undefined")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", secret);
    expect((await call("Bearer nope")).status).toBe(401);
    expect((await call()).status).toBe(401);
  });

  it("sends today's reminders when configured", async () => {
    vi.stubEnv("CRON_SECRET", secret);
    vi.stubEnv("VAPID_PUBLIC_KEY", "public");
    vi.stubEnv("VAPID_PRIVATE_KEY", "private");
    vi.stubEnv("VAPID_SUBJECT", "https://app.example");
    const owner = await seed();
    await createInstallment(owner, { startDate: toVnDateKey(new Date()), paidCount: 0 });
    await addDevice(owner.userId, "phone");

    const response = await call(`Bearer ${secret}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sent: 1, removed: 0, failed: 0 });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [target, payload] = vi.mocked(sendNotification).mock.calls[0];
    expect(target).toEqual({ endpoint: endpointOf("phone"), keys });
    expect(JSON.parse(String(payload))).toMatchObject({
      title: "Đến hạn trả góp",
      body: "iPhone 17 · kỳ 1/12",
    });
    expect(await ReminderLog.countDocuments()).toBe(1);
  });

  it("sends and logs nothing without VAPID keys", async () => {
    vi.stubEnv("CRON_SECRET", secret);
    vi.stubEnv("VAPID_PUBLIC_KEY", "");
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    // Due today, whenever the test runs.
    const owner = await seed();
    await createInstallment(owner, { startDate: toVnDateKey(new Date()), paidCount: 0 });
    await addDevice(owner.userId, "phone");

    const response = await call(`Bearer ${secret}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sent: 0, removed: 0, failed: 0 });
    expect(await ReminderLog.countDocuments()).toBe(0);
  });
});
