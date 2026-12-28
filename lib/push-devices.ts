import { PushSubscription } from "@/models/push-subscription";

/** Forgets one device of this user; does nothing when it is not theirs. */
export async function removePushDevice(userId: string, endpoint: string): Promise<void> {
  await PushSubscription.deleteOne({ userId, endpoint });
}
