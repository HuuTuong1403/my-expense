"use client";

import { Wallet } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { cn } from "@/lib/utils";

/** The wallet the whole app is filtered by: a chip on lists, plain text on the hero card. */
export function WalletSwitcher({ variant = "chip" }: { variant?: "chip" | "hero" }) {
  const { selectedWalletId, setSelectedWalletId, wallets } = useSelectedWallet();

  return (
    <Select
      value={selectedWalletId || "all"}
      onValueChange={(value) => setSelectedWalletId(value === "all" ? "" : value)}
    >
      <SelectTrigger
        aria-label="Ví đang xem"
        className={cn(
          "font-medium",
          variant === "chip"
            ? "max-w-44 rounded-full text-[0.8125rem] data-[size=default]:h-11"
            : "-ml-3 max-w-full border-transparent bg-transparent px-3 text-[0.8125rem] text-hero-muted hover:bg-white/10 data-[size=default]:h-9 md:data-[size=default]:h-9 [&_svg]:text-hero-muted",
        )}
      >
        {variant === "chip" ? <Wallet className="text-primary" /> : null}
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        <SelectItem value="all">Tất cả ví</SelectItem>
        {wallets.map((wallet) => (
          <SelectItem key={wallet.id} value={wallet.id}>
            {wallet.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
