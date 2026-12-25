"use client";

import { Delete } from "lucide-react";
import type { KeypadKey } from "@/lib/keypad";
import { cn } from "@/lib/utils";

const ROWS: KeypadKey[] = [
  "7", "8", "9", "÷",
  "4", "5", "6", "×",
  "1", "2", "3", "−",
  "000", "0", "back", "+",
];
const LABEL: Partial<Record<KeypadKey, string>> = {
  back: "Xóa một số",
  "÷": "Chia",
  "×": "Nhân",
  "−": "Trừ",
  "+": "Cộng",
};

export function AmountKeypad({ onPress }: { onPress: (key: KeypadKey) => void }) {
  return (
    <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Bàn phím số tiền">
      {ROWS.map((key) => {
        const action = key in LABEL;
        return (
          <button
            key={key}
            type="button"
            aria-label={LABEL[key]}
            className={cn(
              "flex h-12 touch-manipulation items-center justify-center rounded-lg font-medium outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-primary-soft [@media(max-height:700px)]:h-10",
              action ? "bg-muted text-xl text-primary" : "bg-card text-[1.625rem]",
              key === "000" && "text-[1.375rem]",
              key === "back" && "text-foreground",
            )}
            onClick={() => onPress(key)}
          >
            {key === "back" ? <Delete className="size-6" /> : key}
          </button>
        );
      })}
    </div>
  );
}
