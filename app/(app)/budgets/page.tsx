import { BudgetManager } from "@/components/budgets/budget-manager";

export default function BudgetsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Ngân sách</h1>
      <BudgetManager />
    </div>
  );
}
