"use client";

import { useSyncExternalStore } from "react";

/** Chromium only, so it is missing from the DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

const listeners = new Set<() => void>();
let promptEvent: BeforeInstallPromptEvent | null = null;
let justInstalled = false;

function notify() {
  listeners.forEach((listener) => listener());
}

// The browser offers this once, soon after the app opens and long before the
// "Thêm" page is visited. The app shell imports this file so it is never missed.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    justInstalled = true;
    promptEvent = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  const standalone = window.matchMedia("(display-mode: standalone)");
  listeners.add(listener);
  standalone.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    standalone.removeEventListener("change", listener);
  };
}

function isInstalled(): boolean {
  return (
    justInstalled ||
    window.matchMedia("(display-mode: standalone)").matches ||
    // Safari on iPhone and iPad.
    (navigator as { standalone?: boolean }).standalone === true
  );
}

async function prompt(): Promise<void> {
  const event = promptEvent;
  if (!event) {
    return;
  }
  // The browser accepts each event only once.
  promptEvent = null;
  await event.prompt();
  notify();
}

export function useInstallPrompt() {
  // "Installed" on the server, so the card never flashes inside the app.
  const installed = useSyncExternalStore(subscribe, isInstalled, () => true);
  const hasPrompt = useSyncExternalStore(
    subscribe,
    () => promptEvent !== null,
    () => false,
  );
  return { installed, hasPrompt, prompt };
}
