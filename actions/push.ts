"use server";

import { vapidConfig } from "@/lib/push";
import { removePushDevice } from "@/lib/push-devices";
import { fail, ok, requireUserId } from "@/lib/session";
import {
  pushEndpointSchema,
  pushStatusSchema,
  pushSubscriptionSchema,
} from "@/lib/validations/push";
import { PushSubscription } from "@/models/push-subscription";
import type { PushStatusClient } from "@/types";

const INVALID = "Dữ liệu không hợp lệ";
const NOT_CONFIGURED = "Thông báo chưa được cấu hình";
const MAX_DEVICES = 10;

export async function getPushStatusAction(endpoint?: string) {
  const parsed = pushStatusSchema.safeParse(endpoint);
  if (!parsed.success) {
    return fail(INVALID);
  }
  const userId = await requireUserId();
  const registered = parsed.data
    ? Boolean(await PushSubscription.exists({ userId, endpoint: parsed.data }))
    : false;
  return ok<PushStatusClient>({ publicKey: vapidConfig()?.publicKey ?? null, registered });
}

/** Registers this device, taking it over from whoever used the browser before. */
export async function savePushSubscriptionAction(input: unknown) {
  const parsed = pushSubscriptionSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  if (!vapidConfig()) {
    return fail(NOT_CONFIGURED);
  }
  const { endpoint, keys } = parsed.data;
  await PushSubscription.updateOne({ endpoint }, { $set: { userId, keys } }, { upsert: true });

  const extra = await PushSubscription.find({ userId })
    .sort({ updatedAt: -1, _id: -1 })
    .skip(MAX_DEVICES)
    .select("_id")
    .lean();
  if (extra.length > 0) {
    await PushSubscription.deleteMany({ _id: { $in: extra.map((row) => row._id) }, userId });
  }
  return ok();
}

export async function removePushSubscriptionAction(input: unknown) {
  const parsed = pushEndpointSchema.safeParse(input);
  if (!parsed.success) {
    return fail(INVALID);
  }
  const userId = await requireUserId();
  await removePushDevice(userId, parsed.data.endpoint);
  return ok();
}
