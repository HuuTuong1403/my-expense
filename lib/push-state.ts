export type PushState = "hidden" | "needs-install" | "unsupported" | "denied" | "off" | "on";

interface PushStateInput {
  /** The server has VAPID keys. */
  configured: boolean;
  supported: boolean;
  ios: boolean;
  installed: boolean;
  permission: NotificationPermission;
  /** The server knows this device's subscription. */
  registered: boolean;
}

/** What to offer on this device for reminder notifications. */
export function pushState(input: PushStateInput): PushState {
  if (!input.configured) {
    return "hidden";
  }
  // iPhone and iPad only offer push to an app opened from the home screen.
  if (input.ios && !input.installed) {
    return "needs-install";
  }
  if (!input.supported) {
    return "unsupported";
  }
  if (input.permission === "denied") {
    return "denied";
  }
  return input.permission === "granted" && input.registered ? "on" : "off";
}
