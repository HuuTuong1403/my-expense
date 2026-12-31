"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { listDebtsAction } from "@/actions/debts";
import { groupByPerson, personKey } from "@/lib/debt";
import type { DebtClient, DebtDirection } from "@/types";

export type DebtTab = DebtDirection | "done";

export const DEBT_TABS: { value: DebtTab; label: string }[] = [
  { value: "lend", label: "Cho vay" },
  { value: "borrow", label: "Đi vay" },
  { value: "done", label: "Đã xong" },
];

export const DIRECTION_LABEL: Record<DebtDirection, string> = {
  lend: "Cho vay",
  borrow: "Đi vay",
};

export const NO_WALLET = "Không dùng ví";

export const DEBTS_QUERY_KEY = ["debts"];

export function useDebts() {
  return useQuery({
    queryKey: DEBTS_QUERY_KEY,
    queryFn: async () => {
      const result = await listDebtsAction();
      if (!result.success) {
        throw new Error("Không tải được khoản nợ");
      }
      return result.data;
    },
  });
}

export function debtTitle(debt: DebtClient): string {
  return debt.note || `Khoản ${DIRECTION_LABEL[debt.direction].toLowerCase()}`;
}

/** Name of the wallet behind an entry of a debt. */
export function walletLabel(entry: { walletId: string | null; walletName?: string }): string {
  return entry.walletId ? (entry.walletName ?? "Ví đã xóa") : NO_WALLET;
}

function tabOf(debt: DebtClient): DebtTab {
  return debt.status === "settled" ? "done" : debt.direction;
}

function viewUrl(tab: DebtTab, person?: string, confirm?: string): string {
  const params = new URLSearchParams({ tab });
  if (person !== undefined) {
    params.set("person", person);
  }
  if (confirm !== undefined) {
    params.set("confirm", confirm);
  }
  return `?${params}`;
}

/**
 * What the page shows, taken from the address: `person` in `tab`, or else the
 * tab and person of the debt named by `confirm` (from a link or notification).
 * `ready` says that `items` has loaded and is not about to be replaced.
 */
export function useDebtView(items: DebtClient[] | undefined, ready: boolean) {
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const personParam = params.get("person");
  const linkedId = params.get("confirm");
  // Address of the person opened from the list, which is one step back from it.
  const pushedUrl = useRef<string | null>(null);

  const linked =
    personParam === null ? items?.find((item) => item.id === linkedId) : undefined;
  const tab: DebtTab = linked
    ? tabOf(linked)
    : (DEBT_TABS.find((entry) => entry.value === tabParam)?.value ?? "lend");
  const groups = groupByPerson((items ?? []).filter((item) => tabOf(item) === tab));
  const key = linked ? personKey(linked.person) : personParam;
  const exact = groups.find((group) => group.key === key);
  // The debts last shown for the person in the address, to find a renamed person again.
  const [last, setLast] = useState({ key: "", ids: "" });
  if (exact) {
    const ids = exact.items.map((item) => item.id).join();
    if (last.key !== exact.key || last.ids !== ids) {
      setLast({ key: exact.key, ids });
    }
  }
  const renamed =
    !exact && key !== null && key === last.key
      ? groups.find((group) => group.items.some((item) => last.ids.includes(item.id)))
      : undefined;
  const opened = exact ?? renamed ?? null;

  const missing = ready && !opened && (personParam !== null || linkedId !== null);
  // Written out in full, so that settling a linked debt does not switch tabs.
  const fullUrl =
    ready && opened && opened.key !== personParam
      ? viewUrl(tab, opened.key, linkedId ?? undefined)
      : null;

  useEffect(() => {
    if (missing) {
      // For example after the person's last debt was settled.
      leavePerson(pushedUrl, tab);
    } else if (fullUrl) {
      replacePerson(pushedUrl, fullUrl);
    }
  }, [missing, fullUrl, tab]);

  return {
    tab,
    groups,
    opened,
    linkedId,
    setTab: (next: DebtTab) => window.history.replaceState(null, "", viewUrl(next)),
    openPerson: (person: string) => {
      const url = viewUrl(tab, person);
      if (opened) {
        // From one person to another, beside the list: the list stays one step back.
        replacePerson(pushedUrl, url);
      } else {
        window.history.pushState(null, "", url);
        pushedUrl.current = window.location.search;
      }
      window.scrollTo(0, 0);
    },
    /** Names in the address the person a wide screen shows by default. */
    pinPerson: (person: string) => {
      if (!opened) {
        window.history.replaceState(null, "", viewUrl(tab, person));
      }
    },
    closePerson: () => leavePerson(pushedUrl, tab),
  };
}

/** Shows another person in the same history entry, still one step from the list if it was. */
function replacePerson(pushedUrl: React.RefObject<string | null>, url: string) {
  const fromList = pushedUrl.current === window.location.search;
  window.history.replaceState(null, "", url);
  if (fromList) {
    pushedUrl.current = window.location.search;
  }
}

/** Back to the list: a step back when it is there, so that no copy of it piles up. */
function leavePerson(pushedUrl: React.RefObject<string | null>, tab: DebtTab) {
  if (pushedUrl.current !== null && pushedUrl.current === window.location.search) {
    pushedUrl.current = null;
    window.history.back();
  } else {
    window.history.replaceState(null, "", viewUrl(tab));
  }
}
