import { ensureInstallmentCategoryAction } from "@/actions/installments";
import { InstallmentsManager } from "@/components/installments/installments-manager";

export default async function InstallmentsPage() {
  await ensureInstallmentCategoryAction();
  return <InstallmentsManager />;
}
