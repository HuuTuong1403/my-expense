import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  NewsFollower,
  isLive,
  mayBePresent,
  othersIn,
  permitKey,
  readPresence,
  readVersion,
  refetchInterval,
} from "@/lib/group-live";
import type { GroupSheet, GroupView } from "@/types";

const AN = "a".repeat(24);
const BINH = "b".repeat(24);
const HA = "c".repeat(24);
const FREE = "d".repeat(24);
const ROW = "1".repeat(24);
const ROW2 = "2".repeat(24);

const person = (id: string, name: string, claimed = true) => ({ id, name, claimed, joinedAt: null });

function sheet(fields: Partial<GroupSheet> = {}): GroupSheet {
  return {
    id: "e".repeat(24),
    name: "Đà Lạt",
    mode: "edit",
    version: 5,
    settingsVersion: 1,
    role: "owner",
    memberId: AN,
    members: [person(AN, "An"), person(BINH, "Bình"), person(HA, "Hà"), person(FREE, "Dũng", false)],
    fundEnabled: false,
    fundPerPerson: 0,
    rows: [],
    today: "2026-12-31",
    ...fields,
  };
}

const at = (rowId: string, column: string) => ({ rowId, column });
const present = (clientId: unknown, data?: unknown, timestamp?: unknown) => ({
  clientId,
  data,
  timestamp,
});

describe("isLive and refetchInterval", () => {
  it("needs the connection and the channel", () => {
    expect(isLive("connected", "attached")).toBe(true);
    // The library leaves the channel "attached" for two minutes after a cut.
    expect(isLive("disconnected", "attached")).toBe(false);
    expect(isLive("connected", "attaching")).toBe(false);
    expect(isLive("suspended", "suspended")).toBe(false);
    expect(isLive("failed", "failed")).toBe(false);
  });

  it("asks every 10 seconds without news, and slowly with them", () => {
    expect(refetchInterval(false)).toBe(10_000);
    expect(refetchInterval(true)).toBe(120_000);
  });
});

describe("readVersion", () => {
  it("takes only a whole number", () => {
    expect(readVersion({ version: 7 })).toBe(7);
    for (const bad of [null, undefined, "7", 7, {}, { version: "7" }, { version: 1.5 }, { version: NaN }]) {
      expect(readVersion(bad)).toBeNull();
    }
  });
});

describe("permitKey", () => {
  const view = (fields: Partial<GroupSheet>): GroupView => ({ state: "sheet", sheet: sheet(fields) });
  const pick: GroupView = { state: "pick", name: "Đà Lạt", members: [] };

  it("has none without a group", () => {
    expect(permitKey(undefined)).toBeNull();
    expect(permitKey({ state: "gone" })).toBeNull();
  });

  it("changes with the role, the member and the link, not with the rows", () => {
    const base = permitKey(view({ linkPath: "/nhom/x" }));
    expect(permitKey(view({ linkPath: "/nhom/x", version: 9, mode: "read" }))).toBe(base);
    expect(permitKey(view({ linkPath: "/nhom/y" }))).not.toBe(base);
    const keys = [
      base,
      permitKey(view({ role: "editor", memberId: BINH })),
      permitKey(view({ role: "editor", memberId: HA })),
      permitKey(view({ role: "reader", memberId: null })),
      permitKey(pick),
      permitKey({ state: "full", name: "Đà Lạt", memberCount: 4 }),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("mayBePresent", () => {
  const view = (fields: Partial<GroupSheet>): GroupView => ({ state: "sheet", sheet: sheet(fields) });

  it("shows a person only when the permit is for the same name", () => {
    const editor = view({ role: "editor", memberId: BINH });
    expect(mayBePresent(`m-${BINH}`, editor)).toBe(true);
    expect(mayBePresent(`m-${HA}`, editor)).toBe(false);
    expect(mayBePresent("d-0123", editor)).toBe(false);
  });

  it("shows everyone else who opened the link as a guest", () => {
    const others: GroupView[] = [
      view({ role: "reader", memberId: null }),
      { state: "pick", name: "", members: [] },
      { state: "full", name: "", memberCount: 4 },
    ];
    for (const other of others) {
      expect(mayBePresent("d-0123", other)).toBe(true);
      expect(mayBePresent(`m-${BINH}`, other)).toBe(false);
    }
    expect(mayBePresent("d-0123", { state: "gone" })).toBe(false);
    expect(mayBePresent("d-0123", undefined)).toBe(false);
  });
});

const GUEST = `d-${"0".repeat(16)}`;
const GUEST2 = `d-${"1".repeat(16)}`;
const people = (...messages: unknown[]) => readPresence(messages, "").people;

describe("readPresence", () => {
  it("takes members with and without a cell", () => {
    expect(people(present(`m-${BINH}`, at(ROW, "amount"), 3), present(`m-${HA}`, null, 4))).toEqual([
      { memberId: BINH, at: at(ROW, "amount"), time: 3 },
      { memberId: HA, at: null, time: 4 },
    ]);
  });

  it("knows every column", () => {
    for (const column of ["date", "payer", "what", "amount", `share:${HA}`]) {
      expect(people(present(`m-${BINH}`, at(ROW, column)))[0].at).toEqual(at(ROW, column));
    }
  });

  it("drops strangers, and the cell when it makes no sense", () => {
    expect(
      readPresence([present("d-0123"), present("x"), present("m-"), present(5), present(undefined), null], ""),
    ).toEqual({ people: [], guests: 0 });
    for (const bad of [
      "text",
      [ROW, "what"],
      { rowId: ROW },
      at("x", "what"),
      at(ROW, "toString"),
      at(ROW, "share:"),
      at(ROW, "share:<b>"),
      { rowId: { $ne: 1 }, column: "what" },
    ]) {
      expect(people(present(`m-${BINH}`, bad))).toEqual([{ memberId: BINH, at: null, time: 0 }]);
    }
  });

  it("copies only the cell", () => {
    const [entry] = people(present(`m-${BINH}`, { ...at(ROW, "what"), name: "An" }));
    expect(entry.at).toEqual(at(ROW, "what"));
  });

  it("counts guests by device, and never puts them in a cell", () => {
    const messages = [present(GUEST, at(ROW, "what")), present(GUEST), present(GUEST2), present(`m-${BINH}`)];
    expect(readPresence(messages, `m-${AN}`)).toEqual({
      people: [{ memberId: BINH, at: null, time: 0 }],
      guests: 2,
    });
  });

  it("leaves out oneself, in every tab", () => {
    expect(readPresence([present(GUEST), present(GUEST), present(GUEST2)], GUEST).guests).toBe(1);
    expect(readPresence([present(`m-${BINH}`), present(`m-${BINH}`)], `m-${BINH}`).people).toEqual([]);
  });
});

describe("othersIn", () => {
  const entry = (memberId: string, cell: ReturnType<typeof at> | null, time = 1) =>
    people(present(`m-${memberId}`, cell, time))[0];

  it("leaves out oneself, strangers and free names, in the order of the columns", () => {
    expect(
      othersIn(sheet(), [
        entry(HA, null),
        entry(BINH, at(ROW, "what")),
        entry(AN, at(ROW, "what")),
        entry(FREE, at(ROW, "what")),
        entry("f".repeat(24), at(ROW, "what")),
      ]),
    ).toEqual([
      { memberId: BINH, at: at(ROW, "what") },
      { memberId: HA, at: null },
    ]);
  });

  it("counts several tabs as one person in the most recent cell", () => {
    const entries = [
      entry(BINH, at(ROW, "what"), 10),
      entry(BINH, at(ROW2, "amount"), 20),
      entry(BINH, null, 30),
    ];
    const expected = [{ memberId: BINH, at: at(ROW2, "amount") }];
    expect(othersIn(sheet(), entries)).toEqual(expected);
    expect(othersIn(sheet(), entries.toReversed())).toEqual(expected);
  });

  it("marks only the owner's cell in read mode", () => {
    const reader = sheet({ mode: "read", role: "reader", memberId: null });
    expect(othersIn(reader, [entry(AN, at(ROW, "what")), entry(BINH, at(ROW, "amount"))])).toEqual([
      { memberId: AN, at: at(ROW, "what") },
      { memberId: BINH, at: null },
    ]);
  });

  it("drops the share column of somebody who is not in the group", () => {
    expect(othersIn(sheet(), [entry(BINH, at(ROW, `share:${"f".repeat(24)}`))])).toEqual([
      { memberId: BINH, at: null },
    ]);
  });
});

describe("NewsFollower", () => {
  let shown: number | null;
  let answers: number[];
  const reload = vi.fn(async () => {
    const next = answers.shift();
    if (next !== undefined) shown = next;
  });
  let news: NewsFollower;

  beforeEach(() => {
    vi.useFakeTimers();
    reload.mockClear();
    shown = 5;
    answers = [];
    news = new NewsFollower({ shownVersion: () => shown, reload });
  });
  afterEach(() => {
    news.stop();
    vi.useRealTimers();
  });

  it("ignores what is already shown", async () => {
    news.receive({ version: 5 });
    news.receive({ version: 4 });
    news.receive({ version: "9" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).not.toHaveBeenCalled();
  });

  it("merges a burst into one reload after 300 ms", async () => {
    answers = [8];
    news.receive({ version: 6 });
    await vi.advanceTimersByTimeAsync(200);
    news.receive({ version: 8 });
    news.receive({ version: 7 });
    await vi.advanceTimersByTimeAsync(99);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload when the version arrived another way meanwhile", async () => {
    news.receive({ version: 6 });
    shown = 6;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).not.toHaveBeenCalled();
  });

  it("does not start a second reload during the first, but follows up", async () => {
    let finish = () => {};
    reload.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = () => {
            shown = 6;
            resolve();
          };
        }),
    );
    news.receive({ version: 6 });
    await vi.advanceTimersByTimeAsync(300);
    news.receive({ version: 7 });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(reload).toHaveBeenCalledTimes(1);
    answers = [7];
    finish();
    await vi.advanceTimersByTimeAsync(300);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("tries again after 10 seconds when the reload brought nothing", async () => {
    news.receive({ version: 6 });
    await vi.advanceTimersByTimeAsync(300);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(reload).toHaveBeenCalledTimes(1);
    answers = [6];
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not let a later change wait for such a retry", async () => {
    news.receive({ version: 6 });
    await vi.advanceTimersByTimeAsync(1_000);
    answers = [7];
    news.receive({ version: 7 });
    await vi.advanceTimersByTimeAsync(300);
    expect(reload).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("without a version on the page, reloads once for each new one", async () => {
    shown = null;
    news.receive({ version: 6 });
    await vi.advanceTimersByTimeAsync(300);
    news.receive({ version: 6 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).toHaveBeenCalledTimes(1);
    news.receive({ version: 7 });
    await vi.advanceTimersByTimeAsync(300);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does nothing after stop", async () => {
    news.receive({ version: 6 });
    news.stop();
    news.receive({ version: 7 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).not.toHaveBeenCalled();
  });
});
