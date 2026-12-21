"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  buildStrategySavingsChartData,
  buildWorkloadCostChartData,
  computeUsdAxisTicks,
} from "@/lib/engine/chart-data";
import type { PortfolioOptimizationResult } from "@/types/optimization";

interface SavingsChartsProps {
  result: PortfolioOptimizationResult;
}

function formatUsdTooltip(value: number | string | ReadonlyArray<number | string> | undefined): string {
  const numeric = typeof value === "number" ? value : Number(value ?? 0);
  if (!Number.isFinite(numeric)) return "$0.00";
  return `$${numeric.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function SavingsCharts({ result }: SavingsChartsProps) {
  const workloadData = useMemo(
    () => buildWorkloadCostChartData(result),
    [result],
  );
  const strategyData = useMemo(
    () => buildStrategySavingsChartData(result),
    [result],
  );
  const workloadAxis = useMemo(() => {
    const maxVal = workloadData.reduce(
      (max, d) => Math.max(max, d.currentMonthlyUsd, d.optimizedMonthlyUsd),
      0,
    );
    return computeUsdAxisTicks(maxVal);
  }, [workloadData]);
  const strategyAxis = useMemo(() => {
    const maxVal = strategyData.reduce(
      (max, d) => Math.max(max, d.monthlySavingsUsd),
      0,
    );
    return computeUsdAxisTicks(maxVal);
  }, [strategyData]);
  const hasStrategySavings = strategyData.some((d) => d.monthlySavingsUsd > 0);

  if (workloadData.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="savings-charts-heading"
      className="mt-6 grid grid-cols-1 gap-4 @3xl:grid-cols-2"
    >
      <h3 id="savings-charts-heading" className="sr-only">
        Cost and savings charts
      </h3>

      <figure className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <figcaption className="mb-3">
          <p className="text-sm font-semibold text-slate-900">
            Current vs. optimized monthly spend
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Estimated monthly expenditure per workload from the deterministic
            engine.
          </p>
        </figcaption>

        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={[...workloadData]}
              margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#475569" }}
                interval={0}
              />
              <YAxis
                ticks={[...workloadAxis.ticks]}
                domain={[0, workloadAxis.domainMax]}
                tickFormatter={workloadAxis.tickFormatter}
                tick={{ fontSize: 11, fill: "#475569" }}
                width={58}
              />
              <Tooltip
                formatter={(value) => formatUsdTooltip(value)}
                contentStyle={{
                  borderRadius: "0.75rem",
                  borderColor: "#e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Bar
                dataKey="currentMonthlyUsd"
                name="Current / mo"
                fill="#0f172a"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="optimizedMonthlyUsd"
                name="Optimized / mo"
                fill="#0f766e"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>

      <figure className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <figcaption className="mb-3">
          <p className="text-sm font-semibold text-slate-900">
            Monthly savings by strategy
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Reconciled incremental savings (excludes separate 20% committed
            capacity scenario).
          </p>
        </figcaption>

        {hasStrategySavings ? (
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...strategyData]}
                margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  interval={0}
                />
                <YAxis
                  ticks={[...strategyAxis.ticks]}
                  domain={[0, strategyAxis.domainMax]}
                  tickFormatter={strategyAxis.tickFormatter}
                  tick={{ fontSize: 11, fill: "#475569" }}
                  width={58}
                />
                <Tooltip
                  formatter={(value) => formatUsdTooltip(value)}
                  contentStyle={{
                    borderRadius: "0.75rem",
                    borderColor: "#e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="monthlySavingsUsd"
                  name="Monthly savings"
                  fill="#0f766e"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-xs text-slate-600">
            No incremental strategy savings apply to these workloads under the
            current quality requirements and assumptions.
          </div>
        )}
      </figure>
    </section>
  );
}
