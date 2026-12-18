import { calculateWorkloadBaseline } from "@/lib/engine/baseline";
import { getModelById } from "@/lib/pricing/catalog";
import type { ResolvedOptimizationOptions } from "@/types/optimization";
import type { ModelPricingEntry } from "@/types/pricing";
import type {
  RecommendationAlternative,
  WorkloadRecommendationResult,
} from "@/types/recommendation";
import type { Workload } from "@/types/workload";
import { splitBigIntByPercent } from "./caching";

export interface RoutingCandidateAllocation {
  readonly eligible: boolean;
  readonly rejectionReason: string | null;
  readonly targetModel: ModelPricingEntry | null;
  readonly targetAlternative: RecommendationAlternative | null;
  readonly easyRequests: bigint;
  readonly remainingRequests: bigint;
  readonly uncachedEasyCostPicoUsd: bigint;
  readonly uncachedRemainingCostPicoUsd: bigint;
  readonly uncachedCombinedCostPicoUsd: bigint;
  readonly assumptions: readonly string[];
  readonly qualityRisks: readonly string[];
}

/**
 * Strategy 4 — Multi-Tier Request Routing.
 * Routes a configurable easy-request share to the cheapest verified model
 * satisfying the workload's quality tier while retaining remaining complex
 * requests on the current model. Never applies a provisional model or bypasses
 * must_stay_frontier quality constraints.
 */
export function evaluateRoutingAllocation(params: {
  readonly workload: Workload;
  readonly currentModel: ModelPricingEntry;
  readonly recommendation: WorkloadRecommendationResult;
  readonly options: ResolvedOptimizationOptions;
}): RoutingCandidateAllocation {
  const { workload, currentModel, recommendation, options } = params;
  const totalRequests = BigInt(workload.requestsPerMonth);
  const { part: easyRequests, remainder: remainingRequests } =
    splitBigIntByPercent(totalRequests, options.easyRequestPercent);

  const reject = (reason: string): RoutingCandidateAllocation => ({
    eligible: false,
    rejectionReason: reason,
    targetModel: null,
    targetAlternative: null,
    easyRequests: 0n,
    remainingRequests: totalRequests,
    uncachedEasyCostPicoUsd: 0n,
    uncachedRemainingCostPicoUsd:
      recommendation.currentBaseline.monthlyTotalCostPicoUsd,
    uncachedCombinedCostPicoUsd:
      recommendation.currentBaseline.monthlyTotalCostPicoUsd,
    assumptions: [],
    qualityRisks: [],
  });

  if (!options.allowMultiTierRouting) {
    return reject("Multi-tier routing was disabled by optimization options.");
  }

  if (options.easyRequestPercent <= 0 || easyRequests === 0n) {
    return reject(
      "Configured easy-request share is 0% (or rounds to 0 requests), so no traffic is routed.",
    );
  }

  if (workload.qualityRequirement === "must_stay_frontier") {
    return reject(
      'Routing to smaller non-Frontier models is disabled because quality requirement is set to "must_stay_frontier".',
    );
  }

  const verifiedTargetAlt = recommendation.recommendedModel;
  if (!verifiedTargetAlt) {
    return reject(
      "No verified cheaper model satisfies the workload's quality tier and token limits for routed requests.",
    );
  }

  const targetModel = getModelById(
    verifiedTargetAlt.providerId,
    verifiedTargetAlt.modelId,
  );
  if (
    !targetModel ||
    !targetModel.calculationReady ||
    targetModel.releaseStatus !== "ga"
  ) {
    return reject("Selected routing target is not GA or calculation-ready.");
  }

  const easySliceBaseline = calculateWorkloadBaseline({
    ...workload,
    providerId: targetModel.providerId,
    modelId: targetModel.modelId,
    requestsPerMonth: Number(easyRequests),
  });

  let remainingSliceCostPicoUsd = 0n;
  if (remainingRequests > 0n) {
    const hardSliceBaseline = calculateWorkloadBaseline({
      ...workload,
      providerId: currentModel.providerId,
      modelId: currentModel.modelId,
      requestsPerMonth: Number(remainingRequests),
    });
    if (!hardSliceBaseline.ok) {
      return reject(hardSliceBaseline.issues.map((i) => i.message).join(" "));
    }
    remainingSliceCostPicoUsd = hardSliceBaseline.data.monthlyTotalCostPicoUsd;
  }

  if (!easySliceBaseline.ok) {
    return reject(easySliceBaseline.issues.map((i) => i.message).join(" "));
  }

  const uncachedEasyCostPicoUsd = easySliceBaseline.data.monthlyTotalCostPicoUsd;
  const uncachedCombinedCostPicoUsd =
    uncachedEasyCostPicoUsd + remainingSliceCostPicoUsd;

  if (
    uncachedCombinedCostPicoUsd >=
    recommendation.currentBaseline.monthlyTotalCostPicoUsd
  ) {
    return reject(
      "Routed combination cost equals or exceeds current baseline; routing provides no savings.",
    );
  }

  return {
    eligible: true,
    rejectionReason: null,
    targetModel,
    targetAlternative: verifiedTargetAlt,
    easyRequests,
    remainingRequests,
    uncachedEasyCostPicoUsd,
    uncachedRemainingCostPicoUsd: remainingSliceCostPicoUsd,
    uncachedCombinedCostPicoUsd,
    assumptions: [
      `Assumes ${options.easyRequestPercent}% of requests (${easyRequests.toLocaleString(
        "en-US",
      )}/${totalRequests.toLocaleString("en-US")}) are routine enough for ${
        targetModel.displayName
      } while keeping ${100 - options.easyRequestPercent}% (${remainingRequests.toLocaleString(
        "en-US",
      )}) on ${currentModel.displayName}.`,
      "Scenario model only: TokenWise does not ship or execute a live production prompt classifier.",
      "Fractional request splits round down to whole easy requests (`floor`), with exact remainder retained on the current model so traffic always reconciles.",
    ],
    qualityRisks: [
      "Misclassifying complex prompts into the smaller tier increases tail-error risk; maintain confidence-threshold fallback to the primary model.",
      verifiedTargetAlt.qualityTradeOffs,
    ],
  };
}
