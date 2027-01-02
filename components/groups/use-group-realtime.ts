"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { openLiveConnection, type LiveConnection } from "@/components/groups/live-connection";
import { useGroupSheet } from "@/components/groups/use-group-sheet";
import { useAwake } from "@/hooks/use-awake";
import type { GroupRef } from "@/lib/group-access";
import {
  NewsFollower,
  mayBePresent,
  othersIn,
  permitKey,
  type Company,
  type OtherPerson,
} from "@/lib/group-live";
import type { CellAt } from "@/lib/sheet-navigation";
import type { GroupView } from "@/types";

const HIDDEN_LIMIT_MS = 60_000;
const RETRY_MS = 60_000;

const NOBODY: OtherPerson[] = [];
const ALONE: Company = { people: [], guests: 0 };

interface RealtimeOptions {
  enabled: boolean;
  /** What the page shows; decides who one is on the channel. */
  view: GroupView | undefined;
  /** `join`: a reload that is already on its way will do. */
  onChange: (options?: { join?: boolean }) => Promise<void>;
}

/**
 * News of changes, and who else has the sheet open. While not `connected`,
 * nothing here tells of changes and nobody is known to be there.
 */
export function useGroupRealtime(ref: GroupRef, { enabled, view, onChange }: RealtimeOptions) {
  const awake = useAwake(HIDDEN_LIMIT_MS);
  const [connected, setConnected] = useState(false);
  const [present, setPresent] = useState(ALONE);
  // Raised to open a new connection for the same permit.
  const [attempt, setAttempt] = useState(0);
  const connection = useRef<LiveConnection | null>(null);
  const activeCell = useRef<CellAt | null>(null);

  const key = enabled && awake ? permitKey(view) : null;
  const shownVersion = useEffectEvent(() =>
    view?.state === "sheet" ? view.sheet.version : null,
  );
  const reload = useEffectEvent(onChange);
  const isAllowed = useEffectEvent((clientId: string) => mayBePresent(clientId, view));

  useEffect(() => {
    if (key === null) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const again = () => setAttempt((count) => count + 1);
    const news = new NewsFollower({
      shownVersion: () => shownVersion(),
      reload: () => reload({ join: true }),
    });
    const opened = openLiveConnection({
      ref,
      mayBePresent: (clientId) => isAllowed(clientId),
      onLive: setConnected,
      onMessage: (data) => news.receive(data),
      onGap: () => void reload(),
      onPresence: setPresent,
      onEnded: (when) => {
        if (when === "now") again();
        else retry = setTimeout(again, RETRY_MS);
      },
    });
    opened.setCell(activeCell.current);
    connection.current = opened;

    // The page may be kept, and come back from the browser's history.
    const onShow = (event: PageTransitionEvent) => event.persisted && again();
    window.addEventListener("pagehide", opened.close);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pagehide", opened.close);
      window.removeEventListener("pageshow", onShow);
      clearTimeout(retry);
      news.stop();
      opened.close();
      connection.current = null;
    };
  }, [ref, key, attempt]);

  const setActiveCell = useCallback((at: CellAt | null) => {
    activeCell.current = at;
    connection.current?.setCell(at);
  }, []);

  const sheet = connected && view?.state === "sheet" ? view.sheet : null;
  const others = useMemo(() => {
    const found = sheet ? othersIn(sheet, present.people) : NOBODY;
    return found.length ? found : NOBODY;
  }, [sheet, present]);

  return { connected, others, guests: present.guests, setActiveCell };
}

/** The sheet, kept up to date: by news when there are any, else by asking regularly. */
export function useLiveGroupSheet(ref: GroupRef, { enabled = true }: { enabled?: boolean } = {}) {
  const [poll, setPoll] = useState(true);
  const group = useGroupSheet(ref, { poll });
  const live = useGroupRealtime(ref, { enabled, view: group.view, onChange: group.refetch });
  if (poll === live.connected) setPoll(!live.connected);

  // null while it is not known who is there.
  const company = live.connected ? { others: live.others, guests: live.guests } : null;
  return { ...group, others: live.others, company, setActiveCell: live.setActiveCell };
}
