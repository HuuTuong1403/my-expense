"use client";

import { useEffect, useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { Chart, type ChartOptions } from "@highcharts/react";
import { Accessibility } from "@highcharts/react/modules/Accessibility";
import { formatVnd, formatVndCompact } from "@/lib/format";
import type { MonthPoint } from "@/lib/month-series";

const VARIABLES = {
  text: "--foreground",
  muted: "--muted-foreground",
  grid: "--border",
  surface: "--popover",
  income: "--chart-1",
  expense: "--chart-2",
};
type ChartPalette = Record<keyof typeof VARIABLES, string>;

const FALLBACK: ChartPalette = {
  text: "#10211d",
  muted: "#566661",
  grid: "#dce5e2",
  surface: "#ffffff",
  income: "#15803d",
  expense: "#ea6a0c",
};

function useChartPalette(): ChartPalette {
  const { resolvedTheme } = useTheme();
  const [palette, setPalette] = useState(FALLBACK);

  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const next = { ...FALLBACK };
    for (const key of Object.keys(VARIABLES) as (keyof typeof VARIABLES)[]) {
      next[key] = style.getPropertyValue(VARIABLES[key]).trim() || FALLBACK[key];
    }
    setPalette(next);
  }, [resolvedTheme]);

  return palette;
}

export function TrendChart({
  data,
  mode = "bar",
}: {
  data: MonthPoint[];
  mode?: "bar" | "line";
}) {
  const palette = useChartPalette();
  const type = mode === "line" ? "line" : "column";

  const options = useMemo<ChartOptions>(
    () => ({
      chart: {
        type,
        backgroundColor: "transparent",
        height: 224,
        spacing: [8, 0, 0, 0],
        style: { fontFamily: "inherit" },
      },
      title: { text: undefined },
      credits: { enabled: false },
      legend: {
        align: "left",
        symbolRadius: 6,
        itemStyle: { color: palette.text, fontWeight: "500", fontSize: "13px" },
        itemHoverStyle: { color: palette.muted },
      },
      xAxis: {
        categories: data.map((point) => point.label),
        lineColor: palette.grid,
        tickLength: 0,
        labels: { style: { color: palette.muted, fontSize: "12px" } },
      },
      yAxis: {
        title: { text: undefined },
        gridLineColor: palette.grid,
        tickAmount: 4,
        labels: {
          style: { color: palette.muted, fontSize: "12px" },
          formatter() {
            return formatVndCompact(Number(this.value));
          },
        },
      },
      tooltip: {
        backgroundColor: palette.surface,
        borderColor: palette.grid,
        style: { color: palette.text },
        shared: true,
        formatter() {
          const rows = (this.points ?? []).map(
            (point) =>
              `<span style="color:${point.color}">\u25CF</span> ${point.series.name}: <b>${formatVnd(point.y ?? 0)}</b>`,
          );
          return [data[this.index]?.label ?? "", ...rows].join("<br/>");
        },
      },
      plotOptions: {
        column: { borderRadius: 4, borderWidth: 0, maxPointWidth: 16, groupPadding: 0.2 },
        line: { marker: { radius: 4, symbol: "circle" }, lineWidth: 2 },
      },
      series: [
        { type, name: "Thu", data: data.map((point) => point.income), color: palette.income },
        { type, name: "Chi", data: data.map((point) => point.expense), color: palette.expense },
      ],
    }),
    [data, palette, type],
  );

  return (
    <div className="h-56">
      <Chart options={options} containerProps={{ style: { width: "100%", height: "100%" } }}>
        <Accessibility />
      </Chart>
    </div>
  );
}
