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

function trimDecimalString(value: number, maxDecimals: number): string {
  const safeDecimals = Math.max(0, Math.min(6, Math.trunc(maxDecimals)));
  return value
    .toFixed(safeDecimals)
    .replace(/\.0+$|(\.\d*[1-9])0+$/, "$1");
}

/**
 * Formats USD axis ticks cleanly across billions, millions, thousands, dollars,
 * and sub-dollar fractions without collapsing distinct steps (such as $1.8k
 * vs $2.4k both rounding to $2k).
 */
export function formatUsdAxisTick(value: number, extraDecimals = 0): string {
  if (!Number.isFinite(value) || value <= 0) return "$0";
  const subUnitDecimals = Math.min(6, 2 + Math.max(0, extraDecimals));

  if (value >= 1_000_000_000) {
    return `$${trimDecimalString(value / 1_000_000_000, subUnitDecimals)}B`;
  }
  if (value >= 1_000_000) {
    return `$${trimDecimalString(value / 1_000_000, subUnitDecimals)}M`;
  }
  if (value >= 1_000) {
    return `$${trimDecimalString(value / 1_000, subUnitDecimals)}k`;
  }
  return `$${trimDecimalString(value, subUnitDecimals)}`;
}

const NICE_STEP_MULTIPLIERS = [
  1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10,
] as const;

export interface UsdAxisScale {
  readonly ticks: readonly number[];
  readonly domainMax: number;
  readonly tickFormatter: (value: number) => string;
  readonly formattedLabels: readonly string[];
}

/**
 * Computes evenly spaced Y-axis ticks from `0` covering `maxValue` and selects
 * the minimum decimal precision that guarantees every formatted tick label is unique.
 */
export function computeUsdAxisTicks(maxValue: number): UsdAxisScale {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return {
      ticks: [0, 1],
      domainMax: 1,
      tickFormatter: (v: number) => formatUsdAxisTick(v, 0),
      formattedLabels: ["$0", "$1"],
    };
  }

  const rawStep = maxValue / 4;
  const exponent = Math.floor(Math.log10(rawStep));
  const scale = 10 ** exponent;
  const fraction = rawStep / scale;
  const multiplier =
    NICE_STEP_MULTIPLIERS.find((m) => m >= fraction - 1e-12) ?? 10;
  const step = Number((multiplier * scale).toPrecision(10));

  const ticks = [0, 1, 2, 3, 4].map((i) =>
    i === 0 ? 0 : Number((step * i).toPrecision(10)),
  );
  const domainMax = ticks[ticks.length - 1]!;

  let extraDecimals = 0;
  let formattedLabels = ticks.map((t) => formatUsdAxisTick(t, extraDecimals));
  while (
    new Set(formattedLabels).size < ticks.length &&
    extraDecimals < 4
  ) {
    extraDecimals += 1;
    formattedLabels = ticks.map((t) => formatUsdAxisTick(t, extraDecimals));
  }

  const appliedExtraDecimals = extraDecimals;
  return {
    ticks,
    domainMax,
    tickFormatter: (v: number) => formatUsdAxisTick(v, appliedExtraDecimals),
    formattedLabels,
  };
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
