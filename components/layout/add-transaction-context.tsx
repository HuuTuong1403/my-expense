"use client";

import { createContext, useContext } from "react";

export const AddTransactionContext = createContext<() => void>(() => {});

/** Opens the "Thêm giao dịch" screen owned by the app shell. */
export function useAddTransaction() {
  return useContext(AddTransactionContext);
}
