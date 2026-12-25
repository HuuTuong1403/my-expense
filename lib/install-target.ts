/** How this browser can put the app on the home screen. */
export type InstallTarget = "prompt" | "ios" | "manual";

export function installTarget({
  userAgent,
  maxTouchPoints,
  hasPrompt,
}: {
  userAgent: string;
  maxTouchPoints: number;
  hasPrompt: boolean;
}): InstallTarget {
  if (hasPrompt) {
    return "prompt";
  }
  // iPads report a Mac user agent; Macs have no touch screen.
  const iPad = /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  return iPad || /iPhone|iPad|iPod/.test(userAgent) ? "ios" : "manual";
}
