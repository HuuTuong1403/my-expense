"use client";

import { useState } from "react";
import { Menu, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { NavLinks } from "@/components/layout/nav-links";
import { BottomNav } from "@/components/layout/bottom-nav";
import { formatVnd } from "@/lib/format";
import { TransactionDialog } from "@/components/transactions/transaction-dialog";

interface AppShellProps {
  children: React.ReactNode;
  totalAvailable: number;
  userName?: string | null;
}

export function AppShell({
  children,
  totalAvailable,
  userName,
}: AppShellProps) {
  const [open, setOpen] = useState(false);
  const [txOpen, setTxOpen] = useState(false);

  return (
    <div className="min-h-full bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r bg-sidebar p-4 md:flex md:flex-col">
        <div className="mb-6 flex items-center gap-2 px-2">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Wallet className="size-4" />
          </div>
          <div>
            <p className="text-sm font-semibold">Sổ thu chi</p>
            <p className="text-xs text-muted-foreground">
              {userName ?? "Cá nhân"}
            </p>
          </div>
        </div>
        <NavLinks />
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setOpen(true)}
            >
              <Menu className="size-4" />
            </Button>
            <div>
              <p className="text-xs text-muted-foreground">Tài sản khả dụng</p>
              <p className="text-base font-semibold">
                {formatVnd(totalAvailable)}
              </p>
            </div>
          </div>
          <Button onClick={() => setTxOpen(true)}>Thêm giao dịch</Button>
        </header>
        <main className="px-4 py-4 pb-24 md:pb-8">{children}</main>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left">
          <SheetHeader>
            <SheetTitle>Sổ thu chi</SheetTitle>
          </SheetHeader>
          <NavLinks className="px-2" onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <BottomNav />
      <TransactionDialog open={txOpen} onOpenChange={setTxOpen} />
    </div>
  );
}
