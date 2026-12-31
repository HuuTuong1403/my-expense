"use client";

import { AmountKeypad } from "@/components/transactions/amount-keypad";
import { Button } from "@/components/ui/button";
import type { KeypadKey } from "@/lib/keypad";

interface SheetKeypadProps {
  /** "Số tiền, dòng 6" */
  title: string;
  hint: string;
  /** Without it only the buttons are shown, for cells filled from a list. */
  onPress?: (key: KeypadKey) => void;
  onNext: () => void;
  onDone: () => void;
  ref?: React.Ref<HTMLDivElement>;
}

/** The panel at the bottom of a phone while a cell is being filled. */
export function SheetKeypad({ title, hint, onPress, onNext, onDone, ref }: SheetKeypadProps) {
  return (
    <div
      ref={ref}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-lg grid-cols-1 gap-2 border-t bg-background px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-t-2xl sm:border-x"
      // The cell keeps the focus, and with it the text cursor.
      onMouseDown={(event) => event.preventDefault()}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="truncate text-[0.9375rem] leading-[1.375rem] font-semibold">{title}</p>
          <p className="truncate text-xs leading-4 text-muted-foreground">{hint || "\u00a0"}</p>
        </div>
        <Button variant="secondary" className="h-11" onClick={onDone}>
          Xong
        </Button>
        <Button className="h-11" onClick={onNext}>
          Ô tiếp
        </Button>
      </div>
      {onPress ? <AmountKeypad onPress={onPress} /> : null}
    </div>
  );
}
