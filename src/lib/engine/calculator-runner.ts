import { z } from "zod";
import { calculatePortfolioBaseline } from "@/lib/engine/baseline";
import {
  DEFAULT_OPTIMIZATION_OPTIONS,
  optimizePortfolio,
} from "@/lib/engine/optimization";
import type { BaselineEngineIssue, PortfolioBaselineResult } from "@/types/engine";
import type {
  OptimizationOptions,
  PortfolioOptimizationResult,
} from "@/types/optimization";
import type { WorkloadList } from "@/types/workload";

export const CalculatorAssumptionsSchema = z.object({
  cacheHitRatePercent: z
    .number({ error: "Enter a number between 0 and 100." })
    .refine(Number.isFinite, "Must be a finite number.")
    .min(0, "Must be at least 0%.")
    .max(100, "Must be 100% or less."),
  easyRequestPercent: z
    .number({ error: "Enter a number between 0 and 100." })
    .refine(Number.isFinite, "Must be a finite number.")
    .min(0, "Must be at least 0%.")
    .max(100, "Must be 100% or less."),
  deepseekOffPeakSharePercent: z
    .number({ error: "Enter a number between 0 and 100." })
    .refine(Number.isFinite, "Must be a finite number.")
    .min(0, "Must be at least 0%.")
    .max(100, "Must be 100% or less."),
  cacheStorageHoursPerMonth: z
    .number({ error: "Enter a whole number between 0 and 744." })
    .int("Must be a whole number of hours.")
    .min(0, "Must be at least 0 hours.")
    .max(744, "Cannot exceed 744 hours in a month."),
});

export type CalculatorAssumptions = z.infer<typeof CalculatorAssumptionsSchema>;

export const DEFAULT_CALCULATOR_ASSUMPTIONS: CalculatorAssumptions = {
  cacheHitRatePercent: DEFAULT_OPTIMIZATION_OPTIONS.cacheHitRatePercent,
  easyRequestPercent: DEFAULT_OPTIMIZATION_OPTIONS.easyRequestPercent,
  deepseekOffPeakSharePercent:
    DEFAULT_OPTIMIZATION_OPTIONS.deepseekOffPeakSharePercent,
  cacheStorageHoursPerMonth:
    DEFAULT_OPTIMIZATION_OPTIONS.cacheStorageHoursPerMonth,
};

export interface CalculatorAnalysisData {
  readonly baseline: PortfolioBaselineResult;
  readonly optimization: PortfolioOptimizationResult;
}

export type CalculatorAnalysisResponse =
  | { readonly ok: true; readonly data: CalculatorAnalysisData }
  | { readonly ok: false; readonly issues: readonly BaselineEngineIssue[] };

/**
 * Single deterministic entrypoint invoked by /calculator after workload
 * validation, orchestrating baseline and multi-strategy optimization checks.
 */
export function runCalculatorAnalysis(
  workloads: WorkloadList,
  options?: OptimizationOptions,
): CalculatorAnalysisResponse {
  const baselineRes = calculatePortfolioBaseline(workloads);
  if (!baselineRes.ok) {
    return { ok: false, issues: baselineRes.issues };
  }

  const optimizationRes = optimizePortfolio(workloads, options);
  if (!optimizationRes.ok) {
    return { ok: false, issues: optimizationRes.issues };
  }

  return {
    ok: true,
    data: {
      baseline: baselineRes.data,
      optimization: optimizationRes.data,
    },
  };
}
