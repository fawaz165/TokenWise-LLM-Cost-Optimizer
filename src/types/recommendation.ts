import type { ProviderId } from "@/types/pricing";
import type { QualityRequirement, TaskType } from "@/types/workload";
import type {
  BaselineEngineIssue,
  PricingTierApplied,
  SerializedWorkloadBaselineResult,
  WorkloadBaselineResult,
} from "./engine";

export type QualityTier = "frontier" | "capable" | "economy";

export type EvidenceConfidence =
  | "evidence_backed"
  | "provisional"
  | "pending_research";

export type RecommendationConfidence = "verified" | "provisional";

export interface ModelTaskPlacement {
  readonly providerId: ProviderId;
  readonly modelId: string;
  readonly taskType: TaskType;
  readonly tier: QualityTier;
  readonly evidenceStatus: EvidenceConfidence;
  readonly supportingSource: string;
  readonly reasoning: string;
  readonly limitations: string;
  readonly tradeOffs: string;
  readonly migrationConsiderations: string;
}

export interface RecommendationAlternative {
  readonly rank: number;
  readonly providerId: ProviderId;
  readonly providerDisplayName: string;
  readonly modelId: string;
  readonly displayName: string;
  readonly taskQualityTier: QualityTier;
  readonly evidenceStatus: Exclude<EvidenceConfidence, "pending_research">;
  readonly recommendationConfidence: RecommendationConfidence;
  readonly outputLimitVerified: boolean;
  readonly pricingTierApplied: PricingTierApplied;
  readonly effectiveInputPricePer1M: number;
  readonly effectiveOutputPricePer1M: number;
  readonly pricingVerifiedAt: string;

  readonly estimatedMonthlyCostPicoUsd: bigint;
  readonly estimatedAnnualCostPicoUsd: bigint;
  readonly monthlySavingsPicoUsd: bigint;
  readonly annualSavingsPicoUsd: bigint;

  readonly estimatedMonthlyCostUsd: number;
  readonly estimatedAnnualCostUsd: number;
  readonly monthlySavingsUsd: number;
  readonly annualSavingsUsd: number;
  readonly savingsPercentage: number;

  readonly reason: string;
  readonly qualityTradeOffs: string;
  readonly limitations: string;
  readonly migrationConsiderations: string;
}

export interface WorkloadRecommendationResult {
  readonly workloadId: string;
  readonly workloadName?: string;
  readonly taskType: TaskType;
  readonly qualityRequirement: QualityRequirement;

  readonly currentBaseline: WorkloadBaselineResult;
  readonly currentModelTaskTier: QualityTier | null;
  readonly currentModelEvidenceStatus: EvidenceConfidence | null;
  readonly currentModelMeetsQualityRequirement: boolean;
  readonly qualityMismatchWarning: string | null;

  readonly recommendedAction: "switch_model" | "retain_current";
  readonly recommendedModel: RecommendationAlternative | null;
  readonly alternatives: readonly RecommendationAlternative[];
  readonly bestProvisionalAlternative: RecommendationAlternative | null;
  readonly provisionalAdditionalMonthlySavingsPicoUsd: bigint;
  readonly provisionalAdditionalAnnualSavingsPicoUsd: bigint;
  readonly provisionalAdditionalMonthlySavingsUsd: number;
  readonly provisionalAdditionalAnnualSavingsUsd: number;
  readonly fewerAlternativesReason: string | null;
  readonly rejectedCandidateSummary: readonly {
    readonly modelId: string;
    readonly reason: string;
  }[];
  readonly evaluationDisclaimer: string;
}

export interface PortfolioRecommendationResult {
  readonly workloads: readonly WorkloadRecommendationResult[];
  readonly totalBaselineMonthlyCostPicoUsd: bigint;
  readonly totalRecommendedMonthlyCostPicoUsd: bigint;
  readonly totalMonthlySavingsPicoUsd: bigint;
  readonly totalAnnualSavingsPicoUsd: bigint;
  readonly totalBaselineMonthlyCostUsd: number;
  readonly totalRecommendedMonthlyCostUsd: number;
  readonly totalMonthlySavingsUsd: number;
  readonly totalAnnualSavingsUsd: number;
  readonly totalSavingsPercentage: number;
  readonly totalProvisionalAdditionalMonthlySavingsPicoUsd: bigint;
  readonly totalProvisionalAdditionalAnnualSavingsPicoUsd: bigint;
  readonly totalProvisionalAdditionalMonthlySavingsUsd: number;
  readonly totalProvisionalAdditionalAnnualSavingsUsd: number;
  readonly evaluationDisclaimer: string;
}

export type RecommendationResponse =
  | { readonly ok: true; readonly data: WorkloadRecommendationResult }
  | { readonly ok: false; readonly issues: readonly BaselineEngineIssue[] };

export type PortfolioRecommendationResponse =
  | { readonly ok: true; readonly data: PortfolioRecommendationResult }
  | { readonly ok: false; readonly issues: readonly BaselineEngineIssue[] };

export interface SerializedRecommendationAlternative {
  readonly rank: number;
  readonly providerId: ProviderId;
  readonly providerDisplayName: string;
  readonly modelId: string;
  readonly displayName: string;
  readonly taskQualityTier: QualityTier;
  readonly evidenceStatus: Exclude<EvidenceConfidence, "pending_research">;
  readonly recommendationConfidence: RecommendationConfidence;
  readonly outputLimitVerified: boolean;
  readonly pricingTierApplied: PricingTierApplied;
  readonly effectiveInputPricePer1M: number;
  readonly effectiveOutputPricePer1M: number;
  readonly pricingVerifiedAt: string;
  readonly estimatedMonthlyCostPicoUsd: string;
  readonly estimatedAnnualCostPicoUsd: string;
  readonly monthlySavingsPicoUsd: string;
  readonly annualSavingsPicoUsd: string;
  readonly estimatedMonthlyCostUsdExact: string;
  readonly estimatedAnnualCostUsdExact: string;
  readonly monthlySavingsUsdExact: string;
  readonly annualSavingsUsdExact: string;
  readonly estimatedMonthlyCostUsd: number;
  readonly estimatedAnnualCostUsd: number;
  readonly monthlySavingsUsd: number;
  readonly annualSavingsUsd: number;
  readonly savingsPercentage: number;
  readonly reason: string;
  readonly qualityTradeOffs: string;
  readonly limitations: string;
  readonly migrationConsiderations: string;
}

export interface SerializedWorkloadRecommendationResult {
  readonly workloadId: string;
  readonly workloadName?: string;
  readonly taskType: TaskType;
  readonly qualityRequirement: QualityRequirement;
  readonly currentBaseline: SerializedWorkloadBaselineResult;
  readonly currentModelTaskTier: QualityTier | null;
  readonly currentModelEvidenceStatus: EvidenceConfidence | null;
  readonly currentModelMeetsQualityRequirement: boolean;
  readonly qualityMismatchWarning: string | null;
  readonly recommendedAction: "switch_model" | "retain_current";
  readonly recommendedModel: SerializedRecommendationAlternative | null;
  readonly alternatives: readonly SerializedRecommendationAlternative[];
  readonly bestProvisionalAlternative: SerializedRecommendationAlternative | null;
  readonly provisionalAdditionalMonthlySavingsPicoUsd: string;
  readonly provisionalAdditionalAnnualSavingsPicoUsd: string;
  readonly provisionalAdditionalMonthlySavingsUsdExact: string;
  readonly provisionalAdditionalAnnualSavingsUsdExact: string;
  readonly provisionalAdditionalMonthlySavingsUsd: number;
  readonly provisionalAdditionalAnnualSavingsUsd: number;
  readonly fewerAlternativesReason: string | null;
  readonly rejectedCandidateSummary: readonly {
    readonly modelId: string;
    readonly reason: string;
  }[];
  readonly evaluationDisclaimer: string;
}

export interface SerializedPortfolioRecommendationResult {
  readonly workloads: readonly SerializedWorkloadRecommendationResult[];
  readonly totalBaselineMonthlyCostPicoUsd: string;
  readonly totalRecommendedMonthlyCostPicoUsd: string;
  readonly totalMonthlySavingsPicoUsd: string;
  readonly totalAnnualSavingsPicoUsd: string;
  readonly totalBaselineMonthlyCostUsdExact: string;
  readonly totalRecommendedMonthlyCostUsdExact: string;
  readonly totalMonthlySavingsUsdExact: string;
  readonly totalAnnualSavingsUsdExact: string;
  readonly totalBaselineMonthlyCostUsd: number;
  readonly totalRecommendedMonthlyCostUsd: number;
  readonly totalMonthlySavingsUsd: number;
  readonly totalAnnualSavingsUsd: number;
  readonly totalSavingsPercentage: number;
  readonly totalProvisionalAdditionalMonthlySavingsPicoUsd: string;
  readonly totalProvisionalAdditionalAnnualSavingsPicoUsd: string;
  readonly totalProvisionalAdditionalMonthlySavingsUsdExact: string;
  readonly totalProvisionalAdditionalAnnualSavingsUsdExact: string;
  readonly totalProvisionalAdditionalMonthlySavingsUsd: number;
  readonly totalProvisionalAdditionalAnnualSavingsUsd: number;
  readonly evaluationDisclaimer: string;
}
