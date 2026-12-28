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
import { matchesServerKey, pushState, type PushState } from "@/lib/push-state";
import { withTimeLimit } from "@/lib/time-limit";

export const PUSH_DESCRIPTION =
  "Nhắc lúc khoảng 8h sáng khi có khoản trả góp hoặc định kỳ cần xác nhận. Chỉ áp dụng cho thiết bị này.";
export const PUSH_DENIED =
  "Bạn đã chặn thông báo. Hãy cho phép lại trong cài đặt của trình duyệt hoặc điện thoại.";
export const PUSH_NEEDS_INSTALL =
  "Trên iPhone và iPad, hãy cài app lên màn hình chính rồi mở từ đó để bật thông báo (cần iOS 16.4 trở lên).";

export const PUSH_ENABLING = "Đang bật thông báo...";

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
  const { publicKey, registered } = result.data;
  return {
    publicKey,
    registered:
      registered &&
      publicKey !== null &&
      matchesServerKey(subscription?.options?.applicationServerKey, publicKey),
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
  const [pending, setPending] = useState<"enable" | "disable" | null>(null);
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

  async function run(
    kind: "enable" | "disable",
    change: () => Promise<void>,
    errorMessage: string,
  ) {
    setPending(kind);
    try {
      await change();
    } catch (error) {
      console.error("[push]", error);
      toast.error(errorMessage);
    } finally {
      await queryClient.invalidateQueries({ queryKey: PUSH_QUERY_KEY });
      setPending(null);
    }
  }

  function enable(): Promise<void> {
    return run("enable", async () => {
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
    return run("disable", async () => {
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

  return {
    state,
    pending: pending !== null,
    /** The browser can need half a minute the first time. */
    enabling: pending === "enable",
    enable,
    disable,
  };
}

/**
 * For logout: turns push off in this browser and returns its endpoint, so that
 * logoutAction can remove it on the server. Never throws, waits 3 seconds at most.
 */
export async function disablePushOnThisDevice(): Promise<string | undefined> {
  let endpoint: string | undefined;
  async function unsubscribe() {
    const subscription = await currentSubscription();
    // Kept even if the next step hangs or fails.
    endpoint = subscription?.endpoint;
    await subscription?.unsubscribe();
  }
  try {
    await withTimeLimit(unsubscribe(), LOGOUT_WAIT_MS);
  } catch (error) {
    console.error("[push]", error);
  }
  return endpoint;
}
