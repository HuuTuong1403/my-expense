"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { differenceInCalendarDays } from "date-fns";
import { listDebtsAction } from "@/actions/debts";
import { keyToLocalDate } from "@/lib/date-range";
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

export function useDebts() {
  return useQuery({
    queryKey: ["debts"],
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

/** dd/MM, with the year only for a far date in another year. */
export function shortDate(key: string, today: string): string {
  const [year, month, day] = key.split("-");
  const near =
    today.startsWith(year) ||
    Math.abs(differenceInCalendarDays(keyToLocalDate(key), keyToLocalDate(today))) < 180;
  return `${day}/${month}${near ? "" : `/${year}`}`;
}

export function overdueText(dueDate: string, today: string): string {
  return `Quá hạn ${differenceInCalendarDays(keyToLocalDate(today), keyToLocalDate(dueDate))} ngày`;
}

/** Active debts due today or overdue, the most overdue first. */
export function dueDebts(items: DebtClient[], today: string) {
  return items
    .filter(
      (item): item is DebtClient & { dueDate: string } =>
        item.status === "active" && item.dueDate !== null && item.dueDate <= today,
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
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
 * `ready` says that `items` is not about to be replaced by newer data.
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
  const opened = groups.find((group) => group.key === key) ?? null;

  const missing = ready && !opened && (personParam !== null || linkedId !== null);
  const linkedUrl =
    ready && linked && linkedId ? viewUrl(tab, personKey(linked.person), linkedId) : null;

  useEffect(() => {
    if (missing) {
      // For example after the person's last debt was settled.
      leavePerson(pushedUrl, tab);
    } else if (linkedUrl) {
      // Written out in full, so that settling the debt does not switch tabs.
      window.history.replaceState(null, "", linkedUrl);
    }
  }, [missing, linkedUrl, tab]);

  return {
    tab,
    groups,
    opened,
    linkedId,
    setTab: (next: DebtTab) => window.history.replaceState(null, "", viewUrl(next)),
    openPerson: (person: string) => {
      const url = viewUrl(tab, person);
      if (url !== window.location.search) {
        window.history.pushState(null, "", url);
        pushedUrl.current = window.location.search;
      }
      window.scrollTo(0, 0);
    },
    closePerson: () => leavePerson(pushedUrl, tab),
  };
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
