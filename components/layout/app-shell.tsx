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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { NavLinks } from "@/components/layout/nav-links";
import { BottomNav } from "@/components/layout/bottom-nav";
import { formatVnd } from "@/lib/format";
import { RecurringRunner } from "@/components/recurring/recurring-runner";
import { TransactionDialog } from "@/components/transactions/transaction-dialog";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";

interface AppShellProps {
  children: React.ReactNode;
  totalAvailable: number;
  userName?: string | null;
}

function WalletSwitcher({ className }: { className?: string }) {
  const { selectedWalletId, setSelectedWalletId, wallets } = useSelectedWallet();

  return (
    <div className={className}>
      <p className="mb-1.5 px-2 text-xs font-medium text-muted-foreground">
        Ví đang xem
      </p>
      <Select
        value={selectedWalletId || "all"}
        onValueChange={(value) =>
          setSelectedWalletId(value === "all" ? "" : value)
        }
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Tất cả ví" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tất cả ví</SelectItem>
          {wallets.map((wallet) => (
            <SelectItem key={wallet.id} value={wallet.id}>
              {wallet.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function HeaderBalance({ totalAvailable }: { totalAvailable: number }) {
  const { selectedWalletId, wallets } = useSelectedWallet();
  const selected = wallets.find((wallet) => wallet.id === selectedWalletId);
  const label = selected ? selected.name : "Tài sản khả dụng";
  const amount = selected ? selected.currentBalance : totalAvailable;

  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-base font-semibold">{formatVnd(amount)}</p>
    </div>
  );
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
        <WalletSwitcher className="mb-4" />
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
            <HeaderBalance totalAvailable={totalAvailable} />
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
          <WalletSwitcher className="mb-4 px-2" />
          <NavLinks className="px-2" onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <BottomNav />
      <RecurringRunner />
      <TransactionDialog open={txOpen} onOpenChange={setTxOpen} />
    </div>
  );
}
