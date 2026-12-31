"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  addRowAction,
  deleteRowAction,
  getGroupViewAction,
  setCellAction,
} from "@/actions/group-sheet";
import { GROUPS_QUERY_KEY, GROUP_SHEET_QUERY_KEY } from "@/components/groups/use-groups";
import { undoToast } from "@/components/undo-toast";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import type { GroupRef } from "@/lib/group-access";
import {
  GROUP_NOT_FOUND,
  NOT_SAVED,
  ROW_GONE,
  SIGNED_OUT,
  TRY_AGAIN,
  WRITE_DENIED,
} from "@/lib/group-form";
import { refetchInterval } from "@/lib/group-live";
import type { CellChange } from "@/lib/group-rows";
import { canWrite } from "@/lib/group-view";
import { newObjectId } from "@/lib/object-id";
import { applyOverlay, newerView, type Overlay } from "@/lib/sheet-overlay";
import type { SendResult } from "@/lib/sheet-sender";
import { SheetWriter } from "@/lib/sheet-writer";
import type { GroupSheet, GroupView } from "@/types";

type WriteAnswer = { success: true; data: { version: number } } | { success: false; error: string };

function toResult(answer: WriteAnswer): SendResult {
  if (answer.success) return { ok: true, version: answer.data.version };
  const again = answer.error === TRY_AGAIN || answer.error === SIGNED_OUT;
  const reason = answer.error === ROW_GONE ? "gone" : again ? "failed" : "refused";
  return { ok: false, reason, message: answer.error };
}

/** The same message once, however many cells it is about. */
function report(message: string) {
  toast.error(message, { id: message });
}

function reportRefusal(message: string) {
  // Why the person may not edit any more is said by the page itself.
  const noAccess = message === WRITE_DENIED || message === GROUP_NOT_FOUND;
  report(noAccess ? NOT_SAVED : message);
}

function withOverlay(sheet: GroupSheet, overlay: Overlay): GroupSheet {
  return { ...sheet, rows: applyOverlay(sheet.rows, sheet.version, overlay) };
}

function sheetQueryKey(ref: GroupRef) {
  return [...GROUP_SHEET_QUERY_KEY, "groupId" in ref ? ref.groupId : ref.token];
}

/**
 * Next sends server actions one after another, so one without an answer holds up
 * all later ones, retries and refetches included. A history update makes it go on
 * with the next. That is how Next works today, not something it promises: should
 * it change, later saves wait for the old request again and stay marked.
 */
export function skipHungAction() {
  window.history.replaceState(null, "", window.location.href);
}

/** What may be done with one sheet, shared by everything on the page that shows it. */
function createSession(queryClient: QueryClient, ref: GroupRef) {
  const queryKey = sheetQueryKey(ref);
  const writer = new SheetWriter({
    addRow: async (row) => toResult(await addRowAction({ ref, row })),
    saveCell: async (rowId, change) => toResult(await setCellAction({ ref, rowId, change })),
    deleteRow: async (rowId) => toResult(await deleteRowAction({ ref, rowId })),
    onRefused: reportRefusal,
    onStuck: skipHungAction,
    onIdle: () => {
      void queryClient.invalidateQueries({ queryKey });
      // The list shows the number of rows and their sum.
      void queryClient.invalidateQueries({ queryKey: GROUPS_QUERY_KEY });
    },
  });

  function shownSheet(): GroupSheet | null {
    const view = queryClient.getQueryData<GroupView>(queryKey);
    return view?.state === "sheet" ? withOverlay(view.sheet, writer.getOverlay()) : null;
  }

  return {
    writer,
    /** Returns the id of the new row: today, paid by oneself. */
    addRow(): string {
      const sheet = shownSheet();
      const id = newObjectId(Date.now(), sheet?.rows.at(-1)?.id);
      if (sheet) {
        void writer.addRow({
          id,
          date: sheet.today,
          payer: sheet.memberId,
          what: "",
          amount: 0,
          shares: {},
        });
      }
      return id;
    },
    saveCell(rowId: string, change: CellChange): void {
      const view = queryClient.getQueryData<GroupView>(queryKey);
      // The text of a cell that was open when the sheet was taken away. Without
      // a login it waits until its owner is back.
      if (view && view.state !== "signedOut" && !canWrite(view)) report(NOT_SAVED);
      else writer.saveCell(rowId, change);
    },
    async deleteRow(rowId: string): Promise<void> {
      const row = shownSheet()?.rows.find((item) => item.id === rowId);
      if (!row || !(await writer.deleteRow(rowId))) return;
      undoToast(row.what ? `Đã xóa dòng ${row.what}` : "Đã xóa dòng", async () => {
        const result = await writer.addRow(row, { quiet: true });
        if (!result.ok) throw new Error(result.message);
        return "Đã khôi phục dòng";
      });
    },
    retry(key: string): void {
      writer.retry(key);
    },
  };
}

type Session = ReturnType<typeof createSession>;

// Kept beside the query cache: unsaved text survives moving around in the app,
// and the page and its table work on the same changes.
const sessions = new WeakMap<QueryClient, Map<string, Session>>();

function useSession(ref: GroupRef): Session {
  const queryClient = useQueryClient();
  const id = sheetQueryKey(ref).join("/");
  let known = sessions.get(queryClient);
  if (!known) {
    known = new Map();
    sessions.set(queryClient, known);
  }
  let session = known.get(id);
  if (!session) {
    session = createSession(queryClient, ref);
    known.set(id, session);
  }
  return session;
}

/** Keys of the cells, and ids of the rows, that could not be sent or are taking long. */
function waitingKeys(overlay: Overlay) {
  const unsaved = new Set<string>();
  const slow = new Set<string>();
  for (const [key, { status }] of [...overlay.cells, ...overlay.rows]) {
    if (status.state === "failed") unsaved.add(key);
    else if (status.state === "saving" && status.slow) slow.add(key);
  }
  return { unsaved: unsaved as ReadonlySet<string>, slow: slow as ReadonlySet<string> };
}

/** The writing half of `useGroupSheet`, for components that are handed the sheet. */
export function useSheetWrites(ref: GroupRef) {
  const { writer, addRow, saveCell, deleteRow, retry } = useSession(ref);
  const overlay = useSyncExternalStore(writer.subscribe, writer.getOverlay, writer.getOverlay);
  const { unsaved, slow } = useMemo(() => waitingKeys(overlay), [overlay]);

  const waiting = [...overlay.cells.values(), ...overlay.rows.values()].some(
    (entry) => entry.status.state !== "saved",
  );
  useLeaveWarning(waiting);

  return { writer, overlay, addRow, saveCell, deleteRow, unsaved, slow, retry };
}

/**
 * The group behind a link or an id, with the changes made here on top. `poll`
 * is for when nothing else tells that the sheet changed; without it, it is still
 * asked for now and then.
 */
export function useGroupSheet(ref: GroupRef, { poll = true }: { poll?: boolean } = {}) {
  const queryClient = useQueryClient();
  const queryKey = sheetQueryKey(ref);
  const { writer, overlay, addRow, saveCell, deleteRow, unsaved, retry } = useSheetWrites(ref);

  const { data, isError, refetch, isFetchedAfterMount } = useQuery({
    queryKey,
    queryFn: async () => {
      const result = await getGroupViewAction(ref);
      if (!result.success) throw new Error(result.error);
      return newerView(queryClient.getQueryData<GroupView>(queryKey), result.data);
    },
    staleTime: 0,
    // Only while the tab is visible.
    refetchInterval: refetchInterval(!poll),
    refetchOnWindowFocus: "always",
  });

  useEffect(() => {
    if (data?.state === "sheet") {
      writer.prune(data.sheet.version, data.sheet.rows.map((row) => row.id));
    }
  }, [data, writer]);

  // A reader must not see text that nobody else will ever get as if it were saved.
  useEffect(() => {
    if ("token" in ref && data && !canWrite(data) && writer.discardFailed()) report(NOT_SAVED);
  }, [ref, data, overlay, writer]);

  const view = useMemo<GroupView | undefined>(() => {
    // From before signing in: the answer to the new login is on its way.
    if (data?.state === "signedOut" && !isFetchedAfterMount) return undefined;
    return data?.state === "sheet" ? { ...data, sheet: withOverlay(data.sheet, overlay) } : data;
  }, [data, overlay, isFetchedAfterMount]);

  return {
    view,
    isError,
    /** `join`: a request that is already on its way will do. */
    refetch: async ({ join = false }: { join?: boolean } = {}) => {
      await refetch({ cancelRefetch: !join });
    },
    addRow,
    saveCell,
    deleteRow,
    unsaved,
    retry,
  };
}
