import { getDashboardSummary } from "@/actions/dashboard";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export default async function DashboardPage() {
  const data = await getDashboardSummary();
  return <DashboardView data={data} />;
}
