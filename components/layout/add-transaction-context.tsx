"use client";

import { createContext, useContext } from "react";
import type { CategoryKind } from "@/types";

/** Values the "Thêm giao dịch" screen starts with. */
export interface TransactionPrefill {
  type: CategoryKind;
  amount: number;
  walletId: string;
  categoryId: string;
  note: string;
}

export const AddTransactionContext = createContext<() => void>(() => {});
export const AddTransactionFromContext = createContext<(prefill: TransactionPrefill) => void>(
  () => {},
);

/** Opens the "Thêm giao dịch" screen owned by the app shell. */
export function useAddTransaction() {
  return useContext(AddTransactionContext);
}

/** The same screen, filled in. Separate, so `onClick={add}` never passes its event as values. */
export function useAddTransactionFrom() {
  return useContext(AddTransactionFromContext);
}
