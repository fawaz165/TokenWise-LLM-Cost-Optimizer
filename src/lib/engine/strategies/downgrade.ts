import { getPlacementsForTask } from "@/data/model-tiers";
import { calculateWorkloadBaseline } from "@/lib/engine/baseline";
import { getModelById } from "@/lib/pricing/catalog";
import type { ModelPricingEntry } from "@/types/pricing";
import type {
  RecommendationAlternative,
  WorkloadRecommendationResult,
} from "@/types/recommendation";
import type { Workload } from "@/types/workload";

const TIER_RANK = {
  economy: 1,
  capable: 2,
  frontier: 3,
} as const;

const REQUIRED_MIN_TIER = {
  cheapest_that_works: 1,
  good_enough: 2,
  must_stay_frontier: 3,
} as const;

export interface VerifiedDowngradeCandidate {
  readonly model: ModelPricingEntry;
  readonly alternative: RecommendationAlternative | null;
  readonly uncachedMonthlyCostPicoUsd: bigint;
  readonly placementReason: string;
  readonly tradeOffs: string;
  readonly limitations: string;
  readonly migrationConsiderations: string;
}

export interface DowngradeEvaluation {
  readonly eligibleCandidates: readonly VerifiedDowngradeCandidate[];
  readonly rejectedReasons: readonly string[];
  readonly provisionalSummaryNote: string | null;
}

/**
 * Strategy 1 — Model Downgrade (Quality-Aware).
 * Extracts strictly verified cheaper candidates from the quality-aware
 * recommendation engine, AND preserves equal/higher-uncached verified models
 * when caching or batch/off-peak features could make them cheaper overall.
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
  const seenKeys = new Set<string>();
  const rejectedReasons: string[] = [];

  const pushVerifiedAlternative = (alt: RecommendationAlternative) => {
    const key = `${alt.providerId}:${alt.modelId}`;
    if (alt.recommendationConfidence !== "verified" || seenKeys.has(key)) {
      return;
    }
    const model = getModelById(alt.providerId, alt.modelId);
    if (!model || !model.calculationReady || model.releaseStatus !== "ga") {
      return;
    }
    const baseline = calculateWorkloadBaseline({
      ...workload,
      providerId: model.providerId,
      modelId: model.modelId,
    });
    if (!baseline.ok) {
      return;
    }
    seenKeys.add(key);
    verifiedCandidates.push({
      model,
      alternative: alt,
      uncachedMonthlyCostPicoUsd: baseline.data.monthlyTotalCostPicoUsd,
      placementReason: alt.reason,
      tradeOffs: alt.qualityTradeOffs,
      limitations: alt.limitations,
      migrationConsiderations: alt.migrationConsiderations,
    });
  };

  for (const alt of recommendation.alternatives) {
    pushVerifiedAlternative(alt);
  }
  if (recommendation.recommendedModel) {
    pushVerifiedAlternative(recommendation.recommendedModel);
  }

  // Also inspect all verified GA task-eligible candidates when caching or batch
  // could make an equal- or higher-list-price model cheaper post-discount.
  const hasDiscountPotential =
    workload.repeatedPrefixPercent > 0 || workload.batchEligiblePercent > 0;
  if (hasDiscountPotential) {
    const minTier = REQUIRED_MIN_TIER[workload.qualityRequirement];
    for (const placement of getPlacementsForTask(workload.taskType)) {
      if (
        placement.providerId === workload.providerId &&
        placement.modelId === workload.modelId
      ) {
        continue;
      }
      const key = `${placement.providerId}:${placement.modelId}`;
      if (seenKeys.has(key)) {
        continue;
      }
      if (
        placement.evidenceStatus !== "evidence_backed" ||
        TIER_RANK[placement.tier] < minTier
      ) {
        continue;
      }
      const model = getModelById(placement.providerId, placement.modelId);
      if (
        !model ||
        !model.calculationReady ||
        model.releaseStatus !== "ga" ||
        model.maxOutputTokens === null
      ) {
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
      seenKeys.add(key);
      verifiedCandidates.push({
        model,
        alternative: null,
        uncachedMonthlyCostPicoUsd: baseline.data.monthlyTotalCostPicoUsd,
        placementReason: `${placement.reasoning} (evaluated for post-caching/batch net savings).`,
        tradeOffs: placement.tradeOffs,
        limitations: placement.limitations,
        migrationConsiderations: placement.migrationConsiderations,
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
