import { linkScreen } from "@/lib/group-view";
import { shareMember, type CellAt, type SheetColumn } from "@/lib/sheet-navigation";
import type { GroupSheet, GroupView } from "@/types";

// What the open page makes of the group's channel. Pure, except for the timers
// of NewsFollower. Everything from other people is checked here: presence comes
// from their browsers, and a permit outlives a change of mode by up to an hour.

const POLL_MS = 10_000;
/** In case a message was lost. */
const SAFETY_MS = 120_000;
const BURST_MS = 300;

/** Whether news arrive: a cut connection leaves the channel "attached" for a while. */
export function isLive(connection: string, channel: string): boolean {
  return connection === "connected" && channel === "attached";
}

export function refetchInterval(live: boolean): number {
  return live ? SAFETY_MS : POLL_MS;
}

/** A permit is good for one role, person and link; null: there is no channel. */
export function permitKey(view: GroupView | undefined): string | null {
  if (!view || view.state === "gone" || view.state === "signedOut") return null;
  const sheet = view.state === "sheet" ? view.sheet : null;
  return [linkScreen(view), sheet?.memberId ?? "", sheet?.linkPath ?? ""].join("|");
}

/**
 * Everyone with the link open is shown: under their name, or as a guest.
 * False when the permit and the page disagree, until the page is up to date.
 */
export function mayBePresent(clientId: string, view: GroupView | undefined): boolean {
  if (!view || view.state === "gone" || view.state === "signedOut") return false;
  return view.state === "sheet" && view.sheet.role !== "reader"
    ? clientId === `m-${view.sheet.memberId}`
    : clientId.startsWith("d-");
}

export interface Presence {
  memberId: string;
  at: CellAt | null;
  time: number;
}

/** Everyone present but oneself. */
export interface Company {
  /** One entry for each tab. */
  people: Presence[];
  /** Devices that only read, or have not picked a name yet. */
  guests: number;
}

/** `at` is null for someone who only watches. */
export interface OtherPerson {
  memberId: string;
  at: CellAt | null;
}

const ID = /^[0-9a-f]{24}$/;
const COLUMNS: readonly string[] = ["date", "payer", "what", "amount"] satisfies SheetColumn[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readCell(data: unknown): CellAt | null {
  if (!isRecord(data)) return null;
  const { rowId, column } = data;
  if (typeof rowId !== "string" || !ID.test(rowId) || typeof column !== "string") return null;
  const known =
    COLUMNS.includes(column) || ID.test(shareMember(column as SheetColumn) ?? "");
  return known ? { rowId, column: column as SheetColumn } : null;
}

export function readPresence(messages: readonly unknown[], ownClientId: string): Company {
  const people: Presence[] = [];
  const guests = new Set<string>();
  for (const message of messages) {
    if (!isRecord(message) || typeof message.clientId !== "string") continue;
    const { clientId, data, timestamp } = message;
    if (clientId === ownClientId) continue;
    if (/^d-[0-9a-f]{16}$/.test(clientId)) guests.add(clientId);
    const [, memberId] = /^m-([0-9a-f]{24})$/.exec(clientId) ?? [];
    if (!memberId) continue;
    people.push({
      memberId,
      at: readCell(data),
      time: typeof timestamp === "number" ? timestamp : 0,
    });
  }
  return { people, guests: guests.size };
}

/** The other people with this sheet open, in the order of their columns. */
export function othersIn(sheet: GroupSheet, present: readonly Presence[]): OtherPerson[] {
  const isMember = (id: string) => sheet.members.some((member) => member.id === id);
  return sheet.members.flatMap(({ id, claimed }, index) => {
    const tabs = present.filter((entry) => entry.memberId === id);
    if (id === sheet.memberId || !claimed || tabs.length === 0) return [];
    // The first member is the owner, who edits in both modes.
    const canEdit = sheet.mode === "edit" || index === 0;
    let latest: Presence | null = null;
    for (const tab of canEdit ? tabs : []) {
      const share = tab.at && shareMember(tab.at.column);
      if (!tab.at || (share && !isMember(share))) continue;
      if (!latest || tab.time > latest.time) latest = tab;
    }
    return [{ memberId: id, at: latest?.at ?? null }];
  });
}

export function readVersion(data: unknown): number | null {
  return isRecord(data) && Number.isSafeInteger(data.version) ? (data.version as number) : null;
}

interface NewsOptions {
  /** null when the page shows something without a version. */
  shownVersion: () => number | null;
  /** Settles also when it failed. */
  reload: () => Promise<unknown>;
}

/** Reloads the page's data when a message tells of a newer version, never twice at once. */
export class NewsFollower {
  private latest = -1;
  /** The version the last reload was for. */
  private handled = -1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private retrying = false;
  private reloading = false;
  private stopped = false;

  constructor(private readonly options: NewsOptions) {}

  receive(data: unknown): void {
    const version = readVersion(data);
    if (this.stopped || version === null || version <= this.latest) return;
    this.latest = version;
    if (this.retrying) this.cancel();
    if (this.isBehind() && !this.reloading) this.schedule(BURST_MS);
  }

  stop(): void {
    this.stopped = true;
    this.cancel();
  }

  private cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.retrying = false;
  }

  private isBehind(): boolean {
    return this.latest > (this.options.shownVersion() ?? this.handled);
  }

  /** Not put off by further news, or a busy sheet would never be reloaded. */
  private schedule(delay: number): void {
    this.timer ??= setTimeout(() => {
      this.cancel();
      void this.follow();
    }, delay);
  }

  private async follow(): Promise<void> {
    if (!this.isBehind()) return;
    const target = this.latest;
    this.reloading = true;
    await this.options.reload();
    this.reloading = false;
    this.handled = target;
    if (this.stopped || !this.isBehind()) return;
    this.retrying = this.latest === target;
    this.schedule(this.retrying ? POLL_MS : BURST_MS);
  }
}
