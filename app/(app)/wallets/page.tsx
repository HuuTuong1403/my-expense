import { WalletManager } from "@/components/wallets/wallet-manager";

export default function WalletsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Tài khoản & Ví</h1>
      <WalletManager />
    </div>
  );
}
