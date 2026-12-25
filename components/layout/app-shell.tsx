"use client";

import { useCallback, useState } from "react";
import { usePathname } from "next/navigation";
import { Wallet } from "lucide-react";
import {
  AddTransactionContext,
  AddTransactionFromContext,
  type TransactionPrefill,
} from "@/components/layout/add-transaction-context";
import { BottomNav, hasBottomNav } from "@/components/layout/bottom-nav";
// Listens for the install offer from the moment the app opens.
import "@/components/layout/install-prompt";
import { NavLinks } from "@/components/layout/nav-links";
import { RecurringRunner } from "@/components/recurring/recurring-runner";
import { TransactionDialog } from "@/components/transactions/transaction-dialog";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: React.ReactNode;
  userName?: string | null;
}

export function AppShell({ children, userName }: AppShellProps) {
  const pathname = usePathname();
  const [txOpen, setTxOpen] = useState(false);
  const [prefill, setPrefill] = useState<TransactionPrefill | null>(null);
  const addTransaction = useCallback(() => {
    setPrefill(null);
    setTxOpen(true);
  }, []);
  const addTransactionFrom = useCallback((values: TransactionPrefill) => {
    setPrefill(values);
    setTxOpen(true);
  }, []);

  return (
    <AddTransactionContext.Provider value={addTransaction}>
      <AddTransactionFromContext.Provider value={addTransactionFrom}>
        <div className="min-h-full">
          <aside className="fixed inset-y-0 left-0 hidden w-62 overflow-y-auto border-r bg-sidebar px-3 py-6 md:flex md:flex-col">
            <div className="mb-6 flex items-center gap-2.5 px-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-hero text-hero-foreground">
                <Wallet className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[1.0625rem] leading-6 font-semibold">Sổ thu chi</p>
                <p className="truncate text-xs text-muted-foreground">{userName ?? "Cá nhân"}</p>
              </div>
            </div>
            <NavLinks />
          </aside>

          <main
            className={cn(
              "px-4 pt-[max(1rem,env(safe-area-inset-top))] md:py-6 md:pr-8 md:pl-[17.5rem]",
              hasBottomNav(pathname)
                ? "pb-[calc(6rem+env(safe-area-inset-bottom))]"
                : "pb-[calc(2rem+env(safe-area-inset-bottom))]",
            )}
          >
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>

          <BottomNav onAdd={addTransaction} />
          <RecurringRunner />
          <TransactionDialog open={txOpen} onOpenChange={setTxOpen} prefill={prefill} />
        </div>
      </AddTransactionFromContext.Provider>
    </AddTransactionContext.Provider>
  );
}
