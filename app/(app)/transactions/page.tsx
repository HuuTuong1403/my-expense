import { TransactionList } from "@/components/transactions/transaction-list";

export default function TransactionsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Giao dịch</h1>
      <TransactionList />
    </div>
  );
}
