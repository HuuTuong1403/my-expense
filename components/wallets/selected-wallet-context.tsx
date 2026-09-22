"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { WalletClient } from "@/types";

const STORAGE_KEY = "selected-wallet-id";

interface SelectedWalletContextValue {
  selectedWalletId: string;
  setSelectedWalletId: (walletId: string) => void;
  wallets: WalletClient[];
}

const SelectedWalletContext = createContext<SelectedWalletContextValue | null>(
  null,
);

interface SelectedWalletProviderProps {
  children: React.ReactNode;
  wallets: WalletClient[];
}

export function SelectedWalletProvider({
  children,
  wallets,
}: SelectedWalletProviderProps) {
  const [selectedWalletId, setSelectedWalletIdState] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null) {
      setSelectedWalletIdState(stored);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    if (
      selectedWalletId &&
      !wallets.some((wallet) => wallet.id === selectedWalletId)
    ) {
      setSelectedWalletIdState("");
      window.localStorage.setItem(STORAGE_KEY, "");
    }
  }, [hydrated, selectedWalletId, wallets]);

  const setSelectedWalletId = useCallback((walletId: string) => {
    setSelectedWalletIdState(walletId);
    window.localStorage.setItem(STORAGE_KEY, walletId);
  }, []);

  const value = useMemo(
    () => ({
      selectedWalletId,
      setSelectedWalletId,
      wallets,
    }),
    [selectedWalletId, setSelectedWalletId, wallets],
  );

  return (
    <SelectedWalletContext.Provider value={value}>
      {children}
    </SelectedWalletContext.Provider>
  );
}

export function useSelectedWallet() {
  const context = useContext(SelectedWalletContext);
  if (!context) {
    throw new Error(
      "useSelectedWallet must be used within SelectedWalletProvider",
    );
  }
  return context;
}
