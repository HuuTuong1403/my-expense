"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { LAST_WALLET_KEY, resolveDefaultWallet } from "@/lib/default-wallet";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readLastWallet(): string | null {
  return window.localStorage.getItem(LAST_WALLET_KEY);
}

export function rememberLastWallet(walletId: string): void {
  if (!walletId) {
    return;
  }
  window.localStorage.setItem(LAST_WALLET_KEY, walletId);
  listeners.forEach((listener) => listener());
}

export function useDefaultWallet(wallets: { id: string }[]): string {
  const { selectedWalletId } = useSelectedWallet();
  const lastUsed = useSyncExternalStore(subscribe, readLastWallet, () => null);
  return useMemo(
    () =>
      resolveDefaultWallet(
        wallets.map((wallet) => wallet.id),
        selectedWalletId,
        lastUsed,
      ),
    [wallets, selectedWalletId, lastUsed],
  );
}
