"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Opens the item named by `?confirm=<id>` (from a notification) once, then drops
 * the parameter so that reload and Back do not open it again.
 *
 * The parameter is read here, not passed down by the page: a refresh after the
 * address changed would otherwise change that prop while the dialog is open.
 */
export function useConfirmLink(ready: boolean, open: (id: string) => void) {
  const linkedId = useSearchParams().get("confirm");
  const [handledId, setHandledId] = useState<string | null>(null);

  // Waits for `ready`: a cached list may miss a period that is now due.
  if (linkedId !== handledId && (linkedId === null || ready)) {
    setHandledId(linkedId);
    if (linkedId !== null) {
      open(linkedId);
    }
  }

  useEffect(() => {
    if (handledId === null) {
      return;
    }
    const url = new URL(window.location.href);
    if (url.searchParams.get("confirm") === handledId) {
      url.searchParams.delete("confirm");
      window.history.replaceState(null, "", url);
    }
  }, [handledId]);
}
