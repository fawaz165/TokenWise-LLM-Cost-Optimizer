import type { ProviderId } from "@/types/pricing";

export type BaselineEngineErrorCode =
  | "INVALID_WORKLOAD"
  | "INVALID_WORKLOAD_LIST"
  | "UNSUPPORTED_MODEL"
  | "MODEL_NOT_CALCULATION_READY"
  | "CONTEXT_WINDOW_EXCEEDED"
  | "MAX_OUTPUT_EXCEEDED";

export interface BaselineEngineIssue {
  readonly code: BaselineEngineErrorCode;
  readonly workloadId?: string;
  readonly field?: string;
  readonly message: string;
}

export type PricingTierApplied = "standard" | "long_context";

export interface WorkloadBaselineResult {
  readonly workloadId: string;
  readonly workloadName?: string;
  readonly providerId: ProviderId;
  readonly modelId: string;
  readonly displayName: string;
  readonly pricingVerifiedAt: string;
  readonly sourceUrl: string;

  readonly pricingTierApplied: PricingTierApplied;
  readonly thresholdTokensApplied: number | null;
  readonly effectiveInputPricePer1M: number;
  readonly effectiveOutputPricePer1M: number;

  readonly monthlyInputTokens: bigint;
  readonly monthlyOutputTokens: bigint;
  readonly monthlyTotalTokens: bigint;

  /** Exact unrounded costs scaled by 10^12 (1 USD = 1_000_000_000_000 picoUsd). */
  readonly monthlyInputCostPicoUsd: bigint;
  readonly monthlyOutputCostPicoUsd: bigint;
  readonly monthlyTotalCostPicoUsd: bigint;
  readonly annualTotalCostPicoUsd: bigint;

  /** Unrounded decimal representations derived from exact picoUsd totals. */
  readonly monthlyInputCostUsd: number;
  readonly monthlyOutputCostUsd: number;
  readonly monthlyTotalCostUsd: number;
  readonly annualTotalCostUsd: number;

  readonly assumptions: readonly string[];
  readonly disclosure: string;
}

export interface PortfolioBaselineResult {
  readonly workloads: readonly WorkloadBaselineResult[];
  readonly totalMonthlyRequests: bigint;
  readonly totalMonthlyInputTokens: bigint;
  readonly totalMonthlyOutputTokens: bigint;
  readonly totalMonthlyTokens: bigint;

  readonly totalMonthlyInputCostPicoUsd: bigint;
  readonly totalMonthlyOutputCostPicoUsd: bigint;
  readonly totalMonthlyCostPicoUsd: bigint;
  readonly totalAnnualCostPicoUsd: bigint;

  readonly totalMonthlyInputCostUsd: number;
  readonly totalMonthlyOutputCostUsd: number;
  readonly totalMonthlyCostUsd: number;
  readonly totalAnnualCostUsd: number;

  readonly pricingVerificationDates: readonly string[];
  readonly disclosure: string;
}

export type BaselineCalculationResponse =
  | { readonly ok: true; readonly data: WorkloadBaselineResult }
  | { readonly ok: false; readonly issues: readonly BaselineEngineIssue[] };

export type PortfolioBaselineResponse =
  | { readonly ok: true; readonly data: PortfolioBaselineResult }
  | { readonly ok: false; readonly issues: readonly BaselineEngineIssue[] };

/**
 * JSON-safe serialized boundary converting BigInt token counts and pico-USD
 * monetary totals into exact decimal strings for future API routes and DB JSONB.
 */
export interface SerializedWorkloadBaselineResult {
  readonly workloadId: string;
  readonly workloadName?: string;
  readonly providerId: ProviderId;
  readonly modelId: string;
  readonly displayName: string;
  readonly pricingVerifiedAt: string;
  readonly sourceUrl: string;
  readonly pricingTierApplied: PricingTierApplied;
  readonly thresholdTokensApplied: number | null;
  readonly effectiveInputPricePer1M: number;
  readonly effectiveOutputPricePer1M: number;
  readonly monthlyInputTokens: string;
  readonly monthlyOutputTokens: string;
  readonly monthlyTotalTokens: string;
  readonly monthlyInputCostPicoUsd: string;
  readonly monthlyOutputCostPicoUsd: string;
  readonly monthlyTotalCostPicoUsd: string;
  readonly annualTotalCostPicoUsd: string;
  readonly monthlyInputCostUsdExact: string;
  readonly monthlyOutputCostUsdExact: string;
  readonly monthlyTotalCostUsdExact: string;
  readonly annualTotalCostUsdExact: string;
  readonly monthlyInputCostUsd: number;
  readonly monthlyOutputCostUsd: number;
  readonly monthlyTotalCostUsd: number;
  readonly annualTotalCostUsd: number;
  readonly assumptions: readonly string[];
  readonly disclosure: string;
}

export interface SerializedPortfolioBaselineResult {
  readonly workloads: readonly SerializedWorkloadBaselineResult[];
  readonly totalMonthlyRequests: string;
  readonly totalMonthlyInputTokens: string;
  readonly totalMonthlyOutputTokens: string;
  readonly totalMonthlyTokens: string;
  readonly totalMonthlyInputCostPicoUsd: string;
  readonly totalMonthlyOutputCostPicoUsd: string;
  readonly totalMonthlyCostPicoUsd: string;
  readonly totalAnnualCostPicoUsd: string;
  readonly totalMonthlyInputCostUsdExact: string;
  readonly totalMonthlyOutputCostUsdExact: string;
  readonly totalMonthlyCostUsdExact: string;
  readonly totalAnnualCostUsdExact: string;
  readonly totalMonthlyInputCostUsd: number;
  readonly totalMonthlyOutputCostUsd: number;
  readonly totalMonthlyCostUsd: number;
  readonly totalAnnualCostUsd: number;
  readonly pricingVerificationDates: readonly string[];
  readonly disclosure: string;
}
