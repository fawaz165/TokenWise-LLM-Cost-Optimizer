import type { PortfolioOptimizationResult } from "@/types/optimization";

export interface WorkloadCostChartPoint {
  readonly id: string;
  readonly label: string;
  readonly currentMonthlyUsd: number;
  readonly optimizedMonthlyUsd: number;
  readonly savingsMonthlyUsd: number;
  readonly annualSavingsUsd: number;
}

export interface StrategySavingsChartPoint {
  readonly strategyId: string;
  readonly label: string;
  readonly monthlySavingsUsd: number;
  readonly annualSavingsUsd: number;
}

function roundForChart(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

function shortenLabel(text: string, maxLen = 22): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

/**
 * Pure visualization adapter transforming deterministic `PortfolioOptimizationResult`
 * values into Recharts-ready series. Performs zero independent cost calculations.
 */
export function buildWorkloadCostChartData(
  result: PortfolioOptimizationResult,
): readonly WorkloadCostChartPoint[] {
  return result.workloads.map((w, idx) => ({
    id: w.workloadId,
    label: shortenLabel(
      w.workloadName && w.workloadName.length > 0
        ? w.workloadName
        : `Workload ${idx + 1}`,
    ),
    currentMonthlyUsd: roundForChart(w.baselineMonthlyCostUsd),
    optimizedMonthlyUsd: roundForChart(w.optimizedMonthlyCostUsd),
    savingsMonthlyUsd: roundForChart(w.monthlySavingsUsd),
    annualSavingsUsd: roundForChart(w.annualSavingsUsd),
  }));
}

/**
 * Builds reconciled incremental strategy savings bars from the deterministic
 * optimization engine breakdown. Keeps Meterline committed capacity separate.
 */
export function buildStrategySavingsChartData(
  result: PortfolioOptimizationResult,
): readonly StrategySavingsChartPoint[] {
  const sb = result.strategyBreakdown;
  const rows: readonly {
    strategyId: string;
    label: string;
    monthlyPico: bigint;
  }[] = [
    {
      strategyId: "model_downgrade",
      label: "Downgrade",
      monthlyPico: sb.modelDowngradePicoUsd,
    },
    {
      strategyId: "multi_tier_routing",
      label: "Routing",
      monthlyPico: sb.multiTierRoutingPicoUsd,
    },
    {
      strategyId: "prompt_caching",
      label: "Caching",
      monthlyPico: sb.promptCachingPicoUsd,
    },
    {
      strategyId: "batch_processing",
      label: "Batch API",
      monthlyPico: sb.batchProcessingPicoUsd,
    },
    {
      strategyId: "deepseek_off_peak",
      label: "Off-peak",
      monthlyPico: sb.deepseekOffPeakPicoUsd,
    },
  ];

  return rows.map((row) => {
    const monthlyUsd = Number(row.monthlyPico) / 1e12;
    return {
      strategyId: row.strategyId,
      label: row.label,
      monthlySavingsUsd: roundForChart(monthlyUsd),
      annualSavingsUsd: roundForChart(monthlyUsd * 12),
    };
  });
}
