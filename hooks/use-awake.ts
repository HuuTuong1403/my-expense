"use client";

import { useEffect, useState } from "react";

/** False once the tab has been hidden for `limitMs`, until it is looked at again. */
export function useAwake(limitMs: number): boolean {
  const [awake, setAwake] = useState(true);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const isHidden = () => document.visibilityState === "hidden";
    // Checked again: a phone may run the timer only when the page is back.
    const sleepLater = () => {
      timer = setTimeout(() => isHidden() && setAwake(false), limitMs);
    };
    const onChange = () => {
      clearTimeout(timer);
      if (isHidden()) sleepLater();
      else setAwake(true);
    };
    if (isHidden()) sleepLater();
    document.addEventListener("visibilitychange", onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onChange);
    };
  }, [limitMs]);

  return awake;
}
