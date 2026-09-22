import { SavingsManager } from "@/components/savings/savings-manager";

export default function SavingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Sổ tiết kiệm</h1>
      <SavingsManager />
    </div>
  );
}
