import { calculateWorkloadBaseline } from "@/lib/engine/baseline";
import { getModelById } from "@/lib/pricing/catalog";
import type { ModelPricingEntry } from "@/types/pricing";
import type {
  RecommendationAlternative,
  WorkloadRecommendationResult,
} from "@/types/recommendation";
import type { Workload } from "@/types/workload";

export interface VerifiedDowngradeCandidate {
  readonly model: ModelPricingEntry;
  readonly alternative: RecommendationAlternative;
  readonly uncachedMonthlyCostPicoUsd: bigint;
}

export interface DowngradeEvaluation {
  readonly eligibleCandidates: readonly VerifiedDowngradeCandidate[];
  readonly rejectedReasons: readonly string[];
  readonly provisionalSummaryNote: string | null;
}

/**
 * Strategy 1 — Model Downgrade (Quality-Aware).
 * Extracts strictly verified cheaper candidates from the quality-aware
 * recommendation engine while excluding provisional models from automatic
 * primary plan selection.
 */
export function evaluateModelDowngradeCandidates(
  workload: Workload,
  recommendation: WorkloadRecommendationResult,
  allowModelDowngrade: boolean,
): DowngradeEvaluation {
  if (!allowModelDowngrade) {
    return {
      eligibleCandidates: [],
      rejectedReasons: [
        "Model downgrade evaluation was disabled by optimization options.",
      ],
      provisionalSummaryNote: null,
    };
  }

  const verifiedCandidates: VerifiedDowngradeCandidate[] = [];
  const rejectedReasons: string[] = [];

  for (const alt of recommendation.alternatives) {
    if (alt.recommendationConfidence !== "verified") {
      continue;
    }
    const model = getModelById(alt.providerId, alt.modelId);
    if (!model || !model.calculationReady || model.releaseStatus !== "ga") {
      continue;
    }
    const baseline = calculateWorkloadBaseline({
      ...workload,
      providerId: model.providerId,
      modelId: model.modelId,
    });
    if (!baseline.ok) {
      continue;
    }
    verifiedCandidates.push({
      model,
      alternative: alt,
      uncachedMonthlyCostPicoUsd: baseline.data.monthlyTotalCostPicoUsd,
    });
  }

  // Also ensure the top verified recommendation (even if ranked past top 3 alternatives)
  // is evaluated so provisional options in top-3 never shadow a verified alternative.
  const primaryVerified = recommendation.recommendedModel;
  if (
    primaryVerified &&
    !verifiedCandidates.some(
      (c) =>
        c.model.providerId === primaryVerified.providerId &&
        c.model.modelId === primaryVerified.modelId,
    )
  ) {
    const model = getModelById(
      primaryVerified.providerId,
      primaryVerified.modelId,
    );
    if (model && model.calculationReady && model.releaseStatus === "ga") {
      verifiedCandidates.push({
        model,
        alternative: primaryVerified,
        uncachedMonthlyCostPicoUsd: primaryVerified.estimatedMonthlyCostPicoUsd,
      });
    }
  }

  let provisionalSummaryNote: string | null = null;
  if (recommendation.bestProvisionalAlternative) {
    provisionalSummaryNote = `${recommendation.bestProvisionalAlternative.displayName} is listed separately as a provisional alternative ($${recommendation.bestProvisionalAlternative.estimatedMonthlyCostUsd.toFixed(
      2,
    )}/mo) and excluded from the primary verified plan because its evidence or output cap is provisional.`;
  }

  if (verifiedCandidates.length === 0) {
    rejectedReasons.push(
      recommendation.bestProvisionalAlternative
        ? `No verified cheaper model satisfies ${workload.taskType} (${workload.qualityRequirement}); retaining current model while keeping ${recommendation.bestProvisionalAlternative.displayName} separate as a provisional opportunity.`
        : `No eligible cheaper model satisfies ${workload.taskType} (${workload.qualityRequirement}) and verified token limits.`,
    );
  }

  return {
    eligibleCandidates: verifiedCandidates,
    rejectedReasons,
    provisionalSummaryNote,
  };
}
