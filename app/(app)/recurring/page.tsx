import { RecurringManager } from "@/components/recurring/recurring-manager";

export default function RecurringPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Giao dịch định kỳ</h1>
      <RecurringManager />
    </div>
  );
}
