"use client";

import dynamic from "next/dynamic";

export const TrendChart = dynamic(
  () => import("./trend-chart-inner").then((mod) => mod.TrendChart),
  {
    ssr: false,
    loading: () => <div className="h-56 animate-pulse rounded-lg bg-muted" />,
  },
);
