"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
}

export function TransactionDialog({
  open,
  onOpenChange,
  transaction,
}: TransactionDialogProps) {
  const [mode, setMode] = useState<DialogMode>(readMode);
  const bulk = !transaction && mode === "bulk";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[90vh] overflow-y-auto",
          bulk ? "sm:max-w-5xl" : "sm:max-w-lg",
        )}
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
        <DialogHeader>
          <DialogTitle>
            {transaction ? "Sửa giao dịch" : "Thêm giao dịch"}
          </DialogTitle>
        </DialogHeader>
        {transaction ? null : (
          <Tabs
            value={mode}
            onValueChange={(value) => {
              const next = value as DialogMode;
              setMode(next);
              window.localStorage.setItem(MODE_KEY, next);
            }}
          >
            <TabsList>
              <TabsTrigger value="single">Một giao dịch</TabsTrigger>
              <TabsTrigger value="bulk">Nhiều giao dịch</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        {bulk ? (
          <TransactionBulkForm
            onDone={() => onOpenChange(false)}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
        {/* Mounted only while open (Radix unmounts closed content), so the
            form initialises from props on every open — keyed per transaction. */}
        {bulk ? null : (
          <TransactionSingleForm
            key={transaction?.id ?? "new"}
            transaction={transaction}
            onDone={() => onOpenChange(false)}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
