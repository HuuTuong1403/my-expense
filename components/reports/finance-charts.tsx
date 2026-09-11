"use client";

import dynamic from "next/dynamic";

export const FinanceCharts = dynamic(
  () => import("./finance-charts-inner").then((mod) => mod.FinanceCharts),
  {
    ssr: false,
    loading: () => <ChartsSkeleton />,
  },
);

function ChartsSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SkeletonCard className="h-64" />
      <SkeletonCard className="h-64" />
      <div className="lg:col-span-2">
        <SkeletonCard className="h-72" />
      </div>
    </div>
  );
}

function SkeletonCard({ className }: { className: string }) {
  return (
    <div className={`rounded-xl bg-card p-4 ring-1 ring-foreground/10 ${className}`}>
      <div className="mb-3 h-4 w-32 animate-pulse rounded bg-muted" />
      <div className="h-[calc(100%-1.75rem)] animate-pulse rounded bg-muted/60" />
    </div>
  );
}
