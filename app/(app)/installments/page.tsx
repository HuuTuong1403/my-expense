import { ensureInstallmentCategoryAction } from "@/actions/installments";
import { InstallmentsManager } from "@/components/installments/installments-manager";

export default async function InstallmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { confirm } = await searchParams;
  await ensureInstallmentCategoryAction();

  const confirmId = typeof confirm === "string" ? confirm : undefined;
  return <InstallmentsManager key={confirmId} confirmId={confirmId} />;
}
