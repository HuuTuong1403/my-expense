"use client";

import { useEffect, useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { Chart, type ChartOptions } from "@highcharts/react";
import { Accessibility } from "@highcharts/react/modules/Accessibility";
import { formatVnd } from "@/lib/format";

interface Slice {
  name: string;
  value: number;
  color: string;
}

interface TrendPoint {
  label: string;
  income: number;
  expense: number;
}

export interface FinanceChartsProps {
  expenseByCategory: Slice[];
  incomeByCategory: Slice[];
  monthlyTrend: TrendPoint[];
  mode?: "bar" | "line";
}

interface ChartPalette {
  text: string;
  muted: string;
  grid: string;
  surface: string;
}

const INCOME_COLOR = "#16a34a";
const EXPENSE_COLOR = "#e11d48";

const FALLBACK_PALETTE: ChartPalette = {
  text: "#171717",
  muted: "#737373",
  grid: "#e5e5e5",
  surface: "#ffffff",
};

function readCssColor(variable: string, fallback: string) {
  if (typeof window === "undefined") {
    return fallback;
  }
  const probe = document.createElement("span");
  probe.style.color = `var(${variable})`;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color || fallback;
}

function useChartPalette(): ChartPalette {
  const { resolvedTheme } = useTheme();
  const [palette, setPalette] = useState<ChartPalette>(FALLBACK_PALETTE);

  useEffect(() => {
    setPalette({
      text: readCssColor("--foreground", FALLBACK_PALETTE.text),
      muted: readCssColor("--muted-foreground", FALLBACK_PALETTE.muted),
      grid: readCssColor("--border", FALLBACK_PALETTE.grid),
      surface: readCssColor("--popover", FALLBACK_PALETTE.surface),
    });
  }, [resolvedTheme]);

  return palette;
}

function baseChartOptions(palette: ChartPalette, height: number): ChartOptions {
  return {
    chart: {
      backgroundColor: "transparent",
      height,
      style: { fontFamily: "inherit" },
    },
    title: { text: undefined },
    credits: { enabled: false },
    legend: {
      itemStyle: { color: palette.text, fontWeight: "500" },
      itemHoverStyle: { color: palette.muted },
    },
    tooltip: {
      backgroundColor: palette.surface,
      borderColor: palette.grid,
      style: { color: palette.text },
    },
  };
}

export function FinanceCharts({
  expenseByCategory,
  incomeByCategory,
  monthlyTrend,
  mode = "bar",
}: FinanceChartsProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="Cơ cấu chi tiêu">
        <CategoryPie data={expenseByCategory} />
      </ChartCard>
      <ChartCard title="Cơ cấu thu nhập">
        <CategoryPie data={incomeByCategory} />
      </ChartCard>
      <div className="lg:col-span-2">
        <ChartCard title="Thu vs Chi">
          <TrendChart data={monthlyTrend} mode={mode} />
        </ChartCard>
      </div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <h3 className="mb-3 text-sm font-medium">{title}</h3>
      {children}
    </div>
  );
}

function CategoryPie({ data }: { data: Slice[] }) {
  const palette = useChartPalette();
  const options = useMemo<ChartOptions>(() => {
    const base = baseChartOptions(palette, 256);
    return {
      ...base,
      chart: {
        ...base.chart,
        type: "pie",
      },
      tooltip: {
        ...base.tooltip,
        pointFormatter() {
          return `<span style="color:${this.color}">\u25CF</span> ${this.name}: <b>${formatVnd(this.y ?? 0)}</b><br/>`;
        },
      },
      plotOptions: {
        pie: {
          innerSize: "62%",
          borderWidth: 2,
          borderColor: "transparent",
          dataLabels: { enabled: false },
          showInLegend: true,
        },
      },
      series: [
        {
          type: "pie",
          name: "Tổng",
          data: data.map((slice) => ({
            name: slice.name,
            y: slice.value,
            color: slice.color,
          })),
        },
      ],
    };
  }, [data, palette]);

  if (data.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Chưa có dữ liệu</p>;
  }

  return (
    <div className="h-64">
      <Chart options={options} containerProps={{ style: { width: "100%", height: "100%" } }}>
        <Accessibility />
      </Chart>
    </div>
  );
}

function TrendChart({ data, mode }: { data: TrendPoint[]; mode: "bar" | "line" }) {
  const palette = useChartPalette();
  const seriesType = mode === "line" ? "line" : "column";

  const options = useMemo<ChartOptions>(() => {
    const base = baseChartOptions(palette, 288);
    return {
      ...base,
      chart: {
        ...base.chart,
        type: seriesType,
      },
      xAxis: {
        categories: data.map((point) => point.label),
        lineColor: palette.grid,
        tickColor: palette.grid,
        labels: { style: { color: palette.muted } },
      },
      yAxis: {
        title: { text: undefined },
        gridLineColor: palette.grid,
        labels: {
          style: { color: palette.muted },
          formatter() {
            return formatVnd(Number(this.value));
          },
        },
      },
      tooltip: {
        ...base.tooltip,
        shared: true,
        formatter() {
          const header = `<span>${this.x}</span><br/>`;
          const rows = (this.points ?? []).map(
            (point) =>
              `<span style="color:${point.color}">\u25CF</span> ${point.series.name}: <b>${formatVnd(point.y ?? 0)}</b><br/>`,
          );
          return header + rows.join("");
        },
      },
      plotOptions: {
        column: {
          borderRadius: 4,
          borderWidth: 0,
          grouping: true,
        },
        line: {
          marker: { radius: 3 },
        },
      },
      series: [
        {
          type: seriesType,
          name: "Thu",
          data: data.map((point) => point.income),
          color: INCOME_COLOR,
        },
        {
          type: seriesType,
          name: "Chi",
          data: data.map((point) => point.expense),
          color: EXPENSE_COLOR,
        },
      ],
    };
  }, [data, palette, seriesType]);

  return (
    <div className="h-72">
      <Chart options={options} containerProps={{ style: { width: "100%", height: "100%" } }}>
        <Accessibility />
      </Chart>
    </div>
  );
}
