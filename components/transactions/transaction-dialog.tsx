"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { TransactionPrefill } from "@/components/layout/add-transaction-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  TransactionSingleForm,
  isNestedOverlay,
} from "@/components/transactions/transaction-single-form";
import { TransactionBulkForm } from "@/components/transactions/transaction-bulk-form";
import { cn } from "@/lib/utils";
import type { TransactionClient } from "@/types";

type DialogMode = "single" | "bulk";
const MODE_KEY = "transaction-dialog-mode";

function readMode(): DialogMode {
  if (typeof window === "undefined") {
    return "single";
  }
  return window.localStorage.getItem(MODE_KEY) === "bulk" ? "bulk" : "single";
}

interface TransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction?: TransactionClient | null;
  /** Starts a new transaction with these values, always in the single form. */
  prefill?: TransactionPrefill | null;
}

export function TransactionDialog({
  open,
  onOpenChange,
  transaction,
  prefill,
}: TransactionDialogProps) {
  const [mode, setMode] = useState<DialogMode>(readMode);
  const bulk = !transaction && !prefill && mode === "bulk";

  function switchMode(next: DialogMode) {
    setMode(next);
    window.localStorage.setItem(MODE_KEY, next);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className={cn(
          "flex flex-col max-sm:top-0 max-sm:h-dvh max-sm:max-h-none max-sm:rounded-none max-sm:pt-[max(0.75rem,env(safe-area-inset-top))]",
          bulk ? "sm:max-w-[min(72rem,calc(100%-2rem))]" : "sm:max-w-lg",
        )}
        onOpenAutoFocus={(event) => {
          // Straight to the amount where there is a real keyboard. On phones the
          // field is hidden (the on-screen keypad is used), so nothing pops up.
          const input = (event.currentTarget as HTMLElement).querySelector<HTMLInputElement>(
            "[data-amount-field] input",
          );
          if (input && input.offsetParent !== null) {
            event.preventDefault();
            input.focus();
            if (prefill) {
              input.select();
            }
          }
        }}
        onPointerDownOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <div className="flex min-h-11 items-center gap-1">
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="-ml-2.5" aria-label="Đóng">
              <X />
            </Button>
          </DialogClose>
          <DialogTitle className="min-w-0 flex-1 truncate pr-0 text-[1.0625rem]">
            {transaction ? "Sửa giao dịch" : "Thêm giao dịch"}
          </DialogTitle>
          {transaction || prefill ? null : (
            <Button
              variant="link"
              className="-mr-2 px-2 text-[0.8125rem] font-medium"
              onClick={() => switchMode(bulk ? "single" : "bulk")}
            >
              {bulk ? "Nhập một" : "Nhập nhiều"}
            </Button>
          )}
        </div>
        {bulk ? (
          <TransactionBulkForm
            onDone={() => onOpenChange(false)}
            onCancel={() => onOpenChange(false)}
          />
        ) : (
          // Mounted only while open (Radix unmounts closed content), so the
          // form initialises from props on every open, keyed per transaction.
          <TransactionSingleForm
            key={transaction?.id ?? "new"}
            transaction={transaction}
            prefill={prefill}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
