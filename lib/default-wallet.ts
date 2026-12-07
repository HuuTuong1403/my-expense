export const LAST_WALLET_KEY = "last-transaction-wallet-id";

/** Header selection → last used wallet → first wallet; ids must still exist. */
export function resolveDefaultWallet(
  walletIds: string[],
  selected: string,
  lastUsed: string | null,
): string {
  if (selected && walletIds.includes(selected)) {
    return selected;
  }
  if (lastUsed && walletIds.includes(lastUsed)) {
    return lastUsed;
  }
  return walletIds[0] ?? "";
}
