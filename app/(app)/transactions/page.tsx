import { TransactionList } from "@/components/transactions/transaction-list";

export default async function TransactionsPage({
  searchParams,
}: PageProps<"/transactions">) {
  const { search } = await searchParams;
  return <TransactionList initialSearch={search !== undefined} />;
}
