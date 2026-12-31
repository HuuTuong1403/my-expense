import type { CellChange } from "@/lib/group-rows";
import type { GroupRowClient } from "@/types";

/** "gone": the row was deleted. "failed": lost on the way, worth sending again. */
export type SendResult =
  | { ok: true; version: number }
  | { ok: false; reason: "refused" | "gone" | "failed"; message: string };

export interface SheetSender {
  addRow(row: GroupRowClient): Promise<SendResult>;
  saveCell(rowId: string, change: CellChange): Promise<SendResult>;
  deleteRow(rowId: string): Promise<SendResult>;
  /** Something typed here was not accepted and is dropped. */
  onRefused(message: string): void;
  /** Everything is sent, or answered after all: time for fresh data. */
  onIdle(): void;
  /** A request got no answer in time. It may still get one. */
  onStuck(): void;
}

export const NO_ANSWER: SendResult = {
  ok: false,
  reason: "failed",
  message: "Không kết nối được, hãy thử lại",
};

/** How long a change may wait before it counts as not saved. */
export const GIVE_UP_MS = 15_000;

/** The answer, or null when it takes too long; `late` then gets it if it still comes. */
export async function answerInTime(
  send: () => Promise<SendResult>,
  late: (result: SendResult) => void,
): Promise<SendResult | null> {
  const answer = send().catch(() => NO_ANSWER);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), GIVE_UP_MS);
  });
  const result = await Promise.race([answer, timeout]);
  clearTimeout(timer);
  if (!result) void answer.then(late);
  return result;
}
