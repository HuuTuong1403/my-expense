import { TrendChart } from "@/components/reports/trend-chart";
import { Card } from "@/components/ui/card";
import type { MonthPoint } from "@/lib/month-series";

interface TrendCardProps {
  title: string;
  data: MonthPoint[];
  mode?: "bar" | "line";
  action?: React.ReactNode;
}

export function TrendCard({ title, data, mode, action }: TrendCardProps) {
  return (
    <Card className="gap-3 p-4 md:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[1.0625rem] leading-6 font-semibold">{title}</h2>
        {action}
      </div>
      <TrendChart data={data} mode={mode} />
    </Card>
  );
}
