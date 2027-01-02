import type { PubSubClient, RealtimeChannel } from "@ably/pubsub-device";
import { getRealtimeGrantAction } from "@/actions/group-sheet";
import { skipHungAction } from "@/components/groups/use-group-sheet";
import type { GroupRef } from "@/lib/group-access";
import { TRY_AGAIN } from "@/lib/group-form";
import { isLive, readPresence, type Company } from "@/lib/group-live";
import type { CellAt } from "@/lib/sheet-navigation";
import type { RealtimeGrant } from "@/types";

const CELL_DELAY_MS = 150;
const DEVICE_LIMIT_MS = 8_000;

/** "none": not set up, or refused. "later": could not be asked. */
type GrantAnswer = RealtimeGrant | "none" | "later";

/** The latest question for a permit. The answer also gives a new device its cookie. */
let asked: Promise<GrantAnswer> | null = null;

function requestGrant(ref: GroupRef): Promise<GrantAnswer> {
  asked = askGrant(ref);
  return asked;
}

async function askGrant(ref: GroupRef): Promise<GrantAnswer> {
  try {
    const result = await getRealtimeGrantAction(ref);
    if (result.success) return result.data ?? "none";
    return result.error === TRY_AGAIN ? "later" : "none";
  } catch {
    return "later";
  }
}

/**
 * Waits until this device has its cookie, by which the server knows it again.
 * Not for long: without one, picking a name still works and brings its own.
 */
export async function deviceReady(ref: GroupRef): Promise<void> {
  const known = (asked ?? requestGrant(ref)).then((answer) =>
    answer === "later" ? requestGrant(ref) : answer,
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<"hung">((resolve) => {
    timer = setTimeout(() => resolve("hung"), DEVICE_LIMIT_MS);
  });
  if ((await Promise.race([known, limit])) === "hung") {
    asked = null;
    skipHungAction();
  }
  clearTimeout(timer);
}

export interface LiveOptions {
  ref: GroupRef;
  /** Whether to be shown to the others as the permit says. */
  mayBePresent: (clientId: string) => boolean;
  onLive: (live: boolean) => void;
  onMessage: (data: unknown) => void;
  /** Messages may have been missed until now. */
  onGap: () => void;
  onPresence: (company: Company) => void;
  /** Ended without being refused: worth opening a new one, soon or some time later. */
  onEnded: (when: "now" | "later") => void;
}

export interface LiveConnection {
  setCell: (at: CellAt | null) => void;
  close: () => void;
}

/**
 * Listens to a group's channel, and shows the others which cell this person is
 * in. Failures are never reported: without it the page refetches regularly.
 */
export function openLiveConnection(options: LiveOptions): LiveConnection {
  let client: PubSubClient | null = null;
  let channel: RealtimeChannel | null = null;
  let live = false;
  let closed = false;
  let present = false;
  let cell: CellAt | null = null;
  let cellTimer: ReturnType<typeof setTimeout> | undefined;

  function setLive(next: boolean) {
    if (next === live) return;
    live = next;
    options.onLive(next);
  }

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(cellTimer);
    // Also takes this person out of the presence at once.
    client?.close();
    setLive(false);
    options.onPresence({ people: [], guests: 0 });
  }

  function end(when: "now" | "later") {
    if (closed) return;
    close();
    options.onEnded(when);
  }

  /** Again after every attach: the cell may have changed while cut off. */
  function enter() {
    if (!present) return;
    channel?.presence.enter(cell).catch(() => {});
  }

  function sendCell() {
    cellTimer = undefined;
    if (present && live) channel?.presence.update(cell).catch(() => {});
  }

  async function open() {
    const grant = await requestGrant(options.ref);
    if (closed || grant === "none") return;
    if (grant === "later") return end("later");
    const ably = await import("@/lib/ably-client").catch(() => null);
    if (closed) return;
    if (!ably) return end("later");

    let unused: string | null = grant.token;
    const getToken = async () => {
      if (unused) {
        const token = unused;
        unused = null;
        return token;
      }
      const next = await requestGrant(options.ref);
      if (typeof next === "object") {
        if (next.clientId === grant.clientId && next.channel === grant.channel) return next.token;
        end("now");
      } else if (next === "none") {
        close();
      }
      // For "later" the library asks again by itself.
      throw new Error("NO_TOKEN");
    };

    present = options.mayBePresent(grant.clientId);
    const opened = ably.createAblyClient({ clientId: grant.clientId, getToken });
    client = opened;
    listen(opened, opened.channels.get(grant.channel), grant.clientId);
  }

  function listen({ connection }: PubSubClient, joined: RealtimeChannel, ownId: string) {
    const { presence } = joined;
    channel = joined;
    const update = () => setLive(!closed && isLive(connection.state, joined.state));
    connection.on(update);
    joined.on(update);
    joined.on("attached", () => {
      if (closed) return;
      options.onGap();
      enter();
    });
    joined.on("update", ({ resumed }) => {
      if (closed || resumed) return;
      options.onGap();
      enter();
    });
    // A refused channel does not come back by itself; an open connection is of no use.
    joined.on("failed", close);

    joined
      .subscribe(({ data }) => {
        if (!closed) options.onMessage(data);
      })
      .catch(() => {});
    presence
      .subscribe(async () => {
        const members = await presence.get({ waitForSync: false }).catch(() => null);
        if (members && !closed) options.onPresence(readPresence(members, ownId));
      })
      .catch(() => {});
  }

  void open().catch(() => end("later"));

  return {
    setCell(at) {
      // Only the ids: this goes through Ably.
      cell = at && { rowId: at.rowId, column: at.column };
      if (!closed) cellTimer ??= setTimeout(sendCell, CELL_DELAY_MS);
    },
    close,
  };
}
