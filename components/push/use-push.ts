"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  getPushStatusAction,
  removePushSubscriptionAction,
  savePushSubscriptionAction,
} from "@/actions/push";
import { useInstallPrompt } from "@/components/layout/install-prompt";
import { installTarget } from "@/lib/install-target";
import { pushState, type PushState } from "@/lib/push-state";

export const PUSH_DESCRIPTION =
  "Nhắc lúc khoảng 8h sáng khi có khoản trả góp hoặc định kỳ cần xác nhận. Chỉ áp dụng cho thiết bị này.";
export const PUSH_DENIED =
  "Bạn đã chặn thông báo. Hãy cho phép lại trong cài đặt của trình duyệt hoặc điện thoại.";
export const PUSH_NEEDS_INSTALL =
  "Trên iPhone và iPad, hãy cài app lên màn hình chính rồi mở từ đó để bật thông báo (cần iOS 16.4 trở lên).";

const PUSH_QUERY_KEY = ["push-status"];
const LOGOUT_WAIT_MS = 3_000;

function isSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** Not `serviceWorker.ready`: that never settles before a worker is registered. */
async function currentSubscription(): Promise<PushSubscription | null> {
  if (!isSupported()) {
    return null;
  }
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function readStatus() {
  const subscription = await currentSubscription();
  const result = await getPushStatusAction(subscription?.endpoint);
  if (!result.success) {
    throw new Error(result.error);
  }
  return {
    ...result.data,
    permission: isSupported() ? Notification.permission : ("default" as const),
  };
}

async function subscribe(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  // The old one may belong to a previous VAPID key, which blocks subscribing again.
  await (await pushManager.getSubscription())?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
}

/** Reminder notifications on this device. */
export function usePush() {
  const queryClient = useQueryClient();
  const { installed } = useInstallPrompt();
  const [pending, setPending] = useState(false);
  // Never cached between visits: the browser and other accounts can change it.
  const { data } = useQuery({
    queryKey: PUSH_QUERY_KEY,
    queryFn: readStatus,
    staleTime: 0,
    gcTime: 0,
  });

  const state: PushState | "loading" = data
    ? pushState({
        configured: data.publicKey !== null,
        supported: isSupported(),
        ios:
          installTarget({
            userAgent: navigator.userAgent,
            maxTouchPoints: navigator.maxTouchPoints,
            hasPrompt: false,
          }) === "ios",
        installed,
        permission: data.permission,
        registered: data.registered,
      })
    : "loading";

  async function run(change: () => Promise<void>, errorMessage: string) {
    setPending(true);
    try {
      await change();
    } catch (error) {
      console.error("[push]", error);
      toast.error(errorMessage);
    } finally {
      await queryClient.invalidateQueries({ queryKey: PUSH_QUERY_KEY });
      setPending(false);
    }
  }

  function enable(): Promise<void> {
    return run(async () => {
      // Must stay the first await: Safari only asks right after a tap.
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        toast.error(PUSH_DENIED);
      }
      if (permission !== "granted" || !data?.publicKey) {
        return;
      }
      const subscription = await subscribe(data.publicKey);
      let saved = false;
      try {
        const result = await savePushSubscriptionAction(subscription.toJSON());
        saved = result.success;
        if (!result.success) {
          toast.error(result.error);
        }
      } finally {
        if (!saved) {
          await subscription.unsubscribe();
        }
      }
    }, "Không bật được thông báo, hãy thử lại");
  }

  function disable(): Promise<void> {
    return run(async () => {
      const subscription = await currentSubscription();
      if (!subscription) {
        return;
      }
      const result = await removePushSubscriptionAction({ endpoint: subscription.endpoint });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      await subscription.unsubscribe();
    }, "Không tắt được thông báo, hãy thử lại");
  }

  return { state, pending, enable, disable };
}

/** For logout: never throws and never holds it up for more than 3 seconds. */
export async function disablePushOnThisDevice(): Promise<void> {
  async function remove() {
    const subscription = await currentSubscription();
    if (subscription) {
      // Either one alone already stops the reminders on this device.
      await Promise.allSettled([
        removePushSubscriptionAction({ endpoint: subscription.endpoint }),
        subscription.unsubscribe(),
      ]);
    }
  }
  const limit = new Promise<void>((resolve) => setTimeout(resolve, LOGOUT_WAIT_MS));
  await Promise.race([remove().catch((error) => console.error("[push]", error)), limit]);
}
