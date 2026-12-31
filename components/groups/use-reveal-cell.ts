"use client";

import { useLayoutEffect } from "react";
import type { CellAt } from "@/lib/sheet-navigation";

/** The smallest table left over a keypad on a very low screen. */
const MIN_HEIGHT = 140;

export function findCell(root: HTMLElement | null, { rowId, column }: CellAt): HTMLElement | null {
  return (
    root?.querySelector<HTMLElement>(`tr[data-row="${rowId}"] > td[data-column="${column}"]`) ??
    null
  );
}

/**
 * Keeps the cell being typed in where it can be seen: not under the header, the
 * totals, the frozen columns or the panel over the bottom of a phone.
 */
export function useRevealCell(
  scroller: React.RefObject<HTMLElement | null>,
  panel: React.RefObject<HTMLElement | null>,
  at: CellAt | undefined,
  compact: boolean,
) {
  const rowId = at?.rowId;
  const column = at?.column;

  useLayoutEffect(() => {
    const root = scroller.current;
    if (!root || !rowId || !column) return;

    function reveal() {
      if (!root || !rowId || !column) return;
      const visible = window.visualViewport;
      const bottom =
        (visible ? visible.offsetTop + visible.height : window.innerHeight) -
        (panel.current?.offsetHeight ?? 0);
      if (compact) {
        const top = Math.max(0, root.getBoundingClientRect().top);
        root.style.setProperty("max-height", `${Math.max(MIN_HEIGHT, bottom - top - 8)}px`);
      }
      const cell = findCell(root, { rowId, column });
      if (!cell) return;
      const box = root.getBoundingClientRect();
      const place = cell.getBoundingClientRect();
      const head = root.querySelector("thead")?.offsetHeight ?? 0;
      const foot = root.querySelector("tfoot")?.offsetHeight ?? 0;
      if (place.top < box.top + head) root.scrollBy(0, place.top - box.top - head);
      else if (place.bottom > box.bottom - foot) {
        root.scrollBy(0, place.bottom - box.bottom + foot);
      }

      const frozen = findCell(root, { rowId, column: "what" });
      if (frozen && getComputedStyle(cell).position !== "sticky") {
        const start = frozen.getBoundingClientRect().right;
        const end = box.left + root.clientLeft + root.clientWidth;
        if (place.left < start) root.scrollBy(place.left - start, 0);
        else if (place.right > end) {
          root.scrollBy(Math.min(place.right - end, place.left - start), 0);
        }
      }
      // And the page, when the table itself is partly off the screen.
      const now = cell.getBoundingClientRect();
      if (now.top < 0) window.scrollBy(0, now.top - head);
      else if (now.bottom > bottom) window.scrollBy(0, now.bottom - bottom + 8);
    }

    reveal();
    // The system keyboard comes up after the cell has the focus.
    window.visualViewport?.addEventListener("resize", reveal);
    return () => {
      window.visualViewport?.removeEventListener("resize", reveal);
      root.style.removeProperty("max-height");
    };
  }, [scroller, panel, rowId, column, compact]);
}
