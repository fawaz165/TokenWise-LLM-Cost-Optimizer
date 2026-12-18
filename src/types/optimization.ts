import type { BaselineEngineIssue, PricingTierApplied } from "./engine";
import type { ProviderId } from "./pricing";
import type {
  RecommendationAlternative,
  SerializedRecommendationAlternative,
  WorkloadRecommendationResult,
} from "./recommendation";
import type { QualityRequirement, TaskType } from "./workload";

export type OptimizationStrategyId =
  | "model_downgrade"
  | "prompt_caching"
  | "batch_processing"
  | "deepseek_off_peak"
  | "multi_tier_routing"
  | "committed_capacity";

export type CacheTtlTier = "short_ttl" | "long_ttl";

export type AllocationPlanKind =
  | "retain_current"
  | "model_downgrade"
  | "multi_tier_routing";

export interface OptimizationOptions {
  /**
   * Percentage of requests assumed easy enough for multi-tier routing (0-100).
   * Defaults to 40%.
   */
  readonly easyRequestPercent?: number;
  /**
   * Percentage of repeated-prefix requests assumed to find a warm cache (0-100).
   * Distinct from repeatedPrefixPercent. Defaults to 80%.
   */
  readonly cacheHitRatePercent?: number;
  /**
   * Cache write TTL tier for providers billing writes by TTL (OpenAI/Anthropic).
   * Defaults to "short_ttl".
   */
  readonly cacheTtlTier?: CacheTtlTier;
  /**
   * Hours per month an explicit cache object stays stored (used when a model
   * bills hourly cache storage, e.g. Gemini 3.5 Flash-Lite $1.00/1M/hr).
   * Defaults to 720 (30 days x 24h continuous retention).
   */
  readonly cacheStorageHoursPerMonth?: number;
  /**
   * Share (0-100%) of DeepSeek batch-eligible traffic that can conservatively
   * be scheduled during off-peak UTC windows. Defaults to 50%.
   */
  readonly deepseekOffPeakSharePercent?: number;
  /**
   * Enables evaluation of 100% verified model downgrade plan. Defaults to true.
   */
  readonly allowModelDowngrade?: boolean;
  /**
   * Enables evaluation of multi-tier routing plan. Defaults to true.
   */
  readonly allowMultiTierRouting?: boolean;
}

export interface ResolvedOptimizationOptions {
  readonly easyRequestPercent: number;
  readonly cacheHitRatePercent: number;
  readonly cacheTtlTier: CacheTtlTier;
  readonly cacheStorageHoursPerMonth: number;
  readonly deepseekOffPeakSharePercent: number;
  readonly allowModelDowngrade: boolean;
  readonly allowMultiTierRouting: boolean;
}

export interface StrategySavingsBreakdown {
  readonly modelDowngradePicoUsd: bigint;
  readonly multiTierRoutingPicoUsd: bigint;
  readonly promptCachingPicoUsd: bigint;
  readonly batchProcessingPicoUsd: bigint;
  readonly deepseekOffPeakPicoUsd: bigint;
}

export interface AppliedOptimizationStrategy {
  readonly strategyId: OptimizationStrategyId;
  readonly label: string;
  readonly applied: boolean;
  readonly incrementalMonthlySavingsPicoUsd: bigint;
  readonly incrementalAnnualSavingsPicoUsd: bigint;
  readonly incrementalMonthlySavingsUsd: number;
  readonly incrementalAnnualSavingsUsd: number;
  readonly reason: string;
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
}

export interface RejectedOptimizationStrategy {
  readonly strategyId: OptimizationStrategyId;
  readonly label: string;
  readonly reason: string;
}

export interface TrafficAllocationSegment {
  readonly segmentLabel: string;
  readonly segmentRole: "primary" | "routed_easy" | "hard_retained";
  readonly providerId: ProviderId;
  readonly modelId: string;
  readonly displayName: string;
  readonly requestCount: bigint;
  readonly batchOrOffPeakRequests: bigint;
  readonly realtimeRequests: bigint;
  readonly cacheAppliedToRealtime: boolean;
  readonly cacheAppliedToBatchOrOffPeak: boolean;
  readonly batchApplied: boolean;
  readonly deepseekOffPeakApplied: boolean;
  readonly uncachedCostPicoUsd: bigint;
  readonly costAfterBatchOrOffPeakPicoUsd: bigint;
  readonly finalOptimizedCostPicoUsd: bigint;
  readonly pricingTierApplied: PricingTierApplied;
  readonly pricingVerifiedAt: string;
}

export interface RoutingScenarioComparison {
  readonly eligible: boolean;
  readonly evaluatedInPrimarySelection: boolean;
  readonly selectedAsPrimaryPlan: boolean;
  readonly targetProviderId: ProviderId | null;
  readonly targetModelId: string | null;
  readonly targetDisplayName: string | null;
  readonly easyRequestPercent: number;
  readonly easyRequests: bigint;
  readonly remainingRequests: bigint;
  readonly uncachedCombinedCostPicoUsd: bigint;
  readonly fullOptimizedCostPicoUsd: bigint;
  readonly savingsVsBaselineMonthlyPicoUsd: bigint;
  readonly savingsVsBaselineMonthlyUsd: number;
  readonly reason: string;
  readonly assumptions: readonly string[];
  readonly qualityRisks: readonly string[];
  readonly productionClassifierImplemented: false;
}

export interface CommittedCapacityScenario {
  readonly strategyId: "committed_capacity";
  readonly scenarioLabel: string;
  readonly isCommercialProviderOffer: false;
  readonly stacksWithOtherDiscounts: false;
  readonly discountRatePercent: 20;
  readonly eligibleListPriceMonthlyPicoUsd: bigint;
  readonly monthlyDiscountPicoUsd: bigint;
  readonly annualDiscountPicoUsd: bigint;
  readonly monthlyCommittedCostPicoUsd: bigint;
  readonly annualCommittedCostPicoUsd: bigint;
  readonly monthlyDiscountUsd: number;
  readonly annualDiscountUsd: number;
  readonly monthlyCommittedCostUsd: number;
  readonly annualCommittedCostUsd: number;
  readonly beatsPrimaryOptimizedPlan: boolean;
  readonly additionalMonthlySavingsOverPrimaryPicoUsd: bigint;
  readonly additionalMonthlySavingsOverPrimaryUsd: number;
  readonly eligibilityNotes: string;
  readonly assumptions: readonly string[];
}

export interface WorkloadOptimizationResult {
  readonly workloadId: string;
  readonly workloadName?: string;
  readonly taskType: TaskType;
  readonly qualityRequirement: QualityRequirement;
  readonly originalProviderId: ProviderId;
  readonly originalModelId: string;
  readonly originalDisplayName: string;
  readonly allocationPlan: AllocationPlanKind;
  readonly primaryTargetProviderId: ProviderId;
  readonly primaryTargetModelId: string;
  readonly primaryTargetDisplayName: string;

  readonly totalRequests: bigint;
  readonly baselineMonthlyCostPicoUsd: bigint;
  readonly baselineAnnualCostPicoUsd: bigint;
  readonly optimizedMonthlyCostPicoUsd: bigint;
  readonly optimizedAnnualCostPicoUsd: bigint;
  readonly monthlySavingsPicoUsd: bigint;
  readonly annualSavingsPicoUsd: bigint;

  readonly baselineMonthlyCostUsd: number;
  readonly baselineAnnualCostUsd: number;
  readonly optimizedMonthlyCostUsd: number;
  readonly optimizedAnnualCostUsd: number;
  readonly monthlySavingsUsd: number;
  readonly annualSavingsUsd: number;
  readonly savingsPercentage: number;

  readonly strategyBreakdown: StrategySavingsBreakdown;
  readonly appliedStrategies: readonly AppliedOptimizationStrategy[];
  readonly rejectedStrategies: readonly RejectedOptimizationStrategy[];
  readonly trafficSegments: readonly TrafficAllocationSegment[];

  readonly recommendationSummary: WorkloadRecommendationResult;
  readonly provisionalAlternative: RecommendationAlternative | null;
  readonly provisionalAdditionalMonthlySavingsPicoUsd: bigint;
  readonly provisionalAdditionalAnnualSavingsPicoUsd: bigint;
  readonly provisionalAdditionalMonthlySavingsUsd: number;
  readonly provisionalAdditionalAnnualSavingsUsd: number;

  readonly routingScenario: RoutingScenarioComparison;
  readonly committedCapacityScenario: CommittedCapacityScenario;

  readonly pricingVerificationDates: readonly string[];
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
}

export interface PortfolioOptimizationResult {
  readonly workloads: readonly WorkloadOptimizationResult[];
  readonly optionsApplied: ResolvedOptimizationOptions;

  readonly baselineMonthlyCostPicoUsd: bigint;
  readonly baselineAnnualCostPicoUsd: bigint;
  readonly optimizedMonthlyCostPicoUsd: bigint;
  readonly optimizedAnnualCostPicoUsd: bigint;
  readonly monthlySavingsPicoUsd: bigint;
  readonly annualSavingsPicoUsd: bigint;

  readonly baselineMonthlyCostUsd: number;
  readonly baselineAnnualCostUsd: number;
  readonly optimizedMonthlyCostUsd: number;
  readonly optimizedAnnualCostUsd: number;
  readonly monthlySavingsUsd: number;
  readonly annualSavingsUsd: number;
  readonly savingsPercentage: number;

  readonly strategyBreakdown: StrategySavingsBreakdown;
  readonly provisionalAdditionalMonthlySavingsPicoUsd: bigint;
  readonly provisionalAdditionalAnnualSavingsPicoUsd: bigint;
  readonly provisionalAdditionalMonthlySavingsUsd: number;
  readonly provisionalAdditionalAnnualSavingsUsd: number;

  readonly committedCapacityScenario: CommittedCapacityScenario;
  readonly pricingVerificationDates: readonly string[];
  readonly pipelineOrderDisclosure: string;
}

export type WorkloadOptimizationResponse =
  | { readonly ok: true; readonly data: WorkloadOptimizationResult }
  | { readonly ok: false; readonly issues: readonly BaselineEngineIssue[] };

export type PortfolioOptimizationResponse =
  | { readonly ok: true; readonly data: PortfolioOptimizationResult }
  | { readonly ok: false; readonly issues: readonly BaselineEngineIssue[] };

// =========================================================================
// JSON-safe serialization DTOs (BigInt -> string + exact USD decimals)
// =========================================================================

export interface SerializedStrategySavingsBreakdown {
  readonly modelDowngradePicoUsd: string;
  readonly multiTierRoutingPicoUsd: string;
  readonly promptCachingPicoUsd: string;
  readonly batchProcessingPicoUsd: string;
  readonly deepseekOffPeakPicoUsd: string;
  readonly modelDowngradeUsdExact: string;
  readonly multiTierRoutingUsdExact: string;
  readonly promptCachingUsdExact: string;
  readonly batchProcessingUsdExact: string;
  readonly deepseekOffPeakUsdExact: string;
}

export interface SerializedAppliedOptimizationStrategy {
  readonly strategyId: OptimizationStrategyId;
  readonly label: string;
  readonly applied: boolean;
  readonly incrementalMonthlySavingsPicoUsd: string;
  readonly incrementalAnnualSavingsPicoUsd: string;
  readonly incrementalMonthlySavingsUsdExact: string;
  readonly incrementalAnnualSavingsUsdExact: string;
  readonly incrementalMonthlySavingsUsd: number;
  readonly incrementalAnnualSavingsUsd: number;
  readonly reason: string;
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
}

export interface SerializedTrafficAllocationSegment {
  readonly segmentLabel: string;
  readonly segmentRole: "primary" | "routed_easy" | "hard_retained";
  readonly providerId: ProviderId;
  readonly modelId: string;
  readonly displayName: string;
  readonly requestCount: string;
  readonly batchOrOffPeakRequests: string;
  readonly realtimeRequests: string;
  readonly cacheAppliedToRealtime: boolean;
  readonly cacheAppliedToBatchOrOffPeak: boolean;
  readonly batchApplied: boolean;
  readonly deepseekOffPeakApplied: boolean;
  readonly uncachedCostPicoUsd: string;
  readonly costAfterBatchOrOffPeakPicoUsd: string;
  readonly finalOptimizedCostPicoUsd: string;
  readonly pricingTierApplied: PricingTierApplied;
  readonly pricingVerifiedAt: string;
}

export interface SerializedRoutingScenarioComparison {
  readonly eligible: boolean;
  readonly evaluatedInPrimarySelection: boolean;
  readonly selectedAsPrimaryPlan: boolean;
  readonly targetProviderId: ProviderId | null;
  readonly targetModelId: string | null;
  readonly targetDisplayName: string | null;
  readonly easyRequestPercent: number;
  readonly easyRequests: string;
  readonly remainingRequests: string;
  readonly uncachedCombinedCostPicoUsd: string;
  readonly fullOptimizedCostPicoUsd: string;
  readonly savingsVsBaselineMonthlyPicoUsd: string;
  readonly savingsVsBaselineMonthlyUsdExact: string;
  readonly savingsVsBaselineMonthlyUsd: number;
  readonly reason: string;
  readonly assumptions: readonly string[];
  readonly qualityRisks: readonly string[];
  readonly productionClassifierImplemented: false;
}

export interface SerializedCommittedCapacityScenario {
  readonly strategyId: "committed_capacity";
  readonly scenarioLabel: string;
  readonly isCommercialProviderOffer: false;
  readonly stacksWithOtherDiscounts: false;
  readonly discountRatePercent: 20;
  readonly eligibleListPriceMonthlyPicoUsd: string;
  readonly monthlyDiscountPicoUsd: string;
  readonly annualDiscountPicoUsd: string;
  readonly monthlyCommittedCostPicoUsd: string;
  readonly annualCommittedCostPicoUsd: string;
  readonly monthlyDiscountUsdExact: string;
  readonly annualDiscountUsdExact: string;
  readonly monthlyCommittedCostUsdExact: string;
  readonly annualCommittedCostUsdExact: string;
  readonly monthlyDiscountUsd: number;
  readonly annualDiscountUsd: number;
  readonly monthlyCommittedCostUsd: number;
  readonly annualCommittedCostUsd: number;
  readonly beatsPrimaryOptimizedPlan: boolean;
  readonly additionalMonthlySavingsOverPrimaryPicoUsd: string;
  readonly additionalMonthlySavingsOverPrimaryUsd: number;
  readonly eligibilityNotes: string;
  readonly assumptions: readonly string[];
}

export interface SerializedWorkloadOptimizationResult {
  readonly workloadId: string;
  readonly workloadName?: string;
  readonly taskType: TaskType;
  readonly qualityRequirement: QualityRequirement;
  readonly originalProviderId: ProviderId;
  readonly originalModelId: string;
  readonly originalDisplayName: string;
  readonly allocationPlan: AllocationPlanKind;
  readonly primaryTargetProviderId: ProviderId;
  readonly primaryTargetModelId: string;
  readonly primaryTargetDisplayName: string;
  readonly totalRequests: string;
  readonly baselineMonthlyCostPicoUsd: string;
  readonly baselineAnnualCostPicoUsd: string;
  readonly optimizedMonthlyCostPicoUsd: string;
  readonly optimizedAnnualCostPicoUsd: string;
  readonly monthlySavingsPicoUsd: string;
  readonly annualSavingsPicoUsd: string;
  readonly baselineMonthlyCostUsdExact: string;
  readonly optimizedMonthlyCostUsdExact: string;
  readonly monthlySavingsUsdExact: string;
  readonly annualSavingsUsdExact: string;
  readonly baselineMonthlyCostUsd: number;
  readonly baselineAnnualCostUsd: number;
  readonly optimizedMonthlyCostUsd: number;
  readonly optimizedAnnualCostUsd: number;
  readonly monthlySavingsUsd: number;
  readonly annualSavingsUsd: number;
  readonly savingsPercentage: number;
  readonly strategyBreakdown: SerializedStrategySavingsBreakdown;
  readonly appliedStrategies: readonly SerializedAppliedOptimizationStrategy[];
  readonly rejectedStrategies: readonly RejectedOptimizationStrategy[];
  readonly trafficSegments: readonly SerializedTrafficAllocationSegment[];
  readonly provisionalAlternative: SerializedRecommendationAlternative | null;
  readonly provisionalAdditionalMonthlySavingsPicoUsd: string;
  readonly provisionalAdditionalAnnualSavingsPicoUsd: string;
  readonly provisionalAdditionalMonthlySavingsUsd: number;
  readonly provisionalAdditionalAnnualSavingsUsd: number;
  readonly routingScenario: SerializedRoutingScenarioComparison;
  readonly committedCapacityScenario: SerializedCommittedCapacityScenario;
  readonly pricingVerificationDates: readonly string[];
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
}

export interface SerializedPortfolioOptimizationResult {
  readonly workloads: readonly SerializedWorkloadOptimizationResult[];
  readonly optionsApplied: ResolvedOptimizationOptions;
  readonly baselineMonthlyCostPicoUsd: string;
  readonly baselineAnnualCostPicoUsd: string;
  readonly optimizedMonthlyCostPicoUsd: string;
  readonly optimizedAnnualCostPicoUsd: string;
  readonly monthlySavingsPicoUsd: string;
  readonly annualSavingsPicoUsd: string;
  readonly baselineMonthlyCostUsdExact: string;
  readonly optimizedMonthlyCostUsdExact: string;
  readonly monthlySavingsUsdExact: string;
  readonly annualSavingsUsdExact: string;
  readonly baselineMonthlyCostUsd: number;
  readonly baselineAnnualCostUsd: number;
  readonly optimizedMonthlyCostUsd: number;
  readonly optimizedAnnualCostUsd: number;
  readonly monthlySavingsUsd: number;
  readonly annualSavingsUsd: number;
  readonly savingsPercentage: number;
  readonly strategyBreakdown: SerializedStrategySavingsBreakdown;
  readonly provisionalAdditionalMonthlySavingsPicoUsd: string;
  readonly provisionalAdditionalAnnualSavingsPicoUsd: string;
  readonly provisionalAdditionalMonthlySavingsUsd: number;
  readonly provisionalAdditionalAnnualSavingsUsd: number;
  readonly committedCapacityScenario: SerializedCommittedCapacityScenario;
  readonly pricingVerificationDates: readonly string[];
  readonly pipelineOrderDisclosure: string;
}
