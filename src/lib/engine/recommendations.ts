import {
  getModelTaskPlacement,
  getPlacementsForTask,
} from "@/data/model-tiers";
import { getModelById, getProviderById } from "@/lib/pricing/catalog";
import { WorkloadListSchema } from "@/lib/validation/workload";
import type { BaselineEngineIssue } from "@/types/engine";
import type {
  EvidenceConfidence,
  PortfolioRecommendationResponse,
  PortfolioRecommendationResult,
  QualityTier,
  RecommendationAlternative,
  RecommendationConfidence,
  RecommendationResponse,
  SerializedPortfolioRecommendationResult,
  SerializedRecommendationAlternative,
  SerializedWorkloadRecommendationResult,
  WorkloadRecommendationResult,
} from "@/types/recommendation";
import type { QualityRequirement } from "@/types/workload";
import { calculateWorkloadBaseline } from "./baseline";
import { resolveModelLimitsAndRates } from "./limits";
import {
  picoUsdToDecimalString,
  picoUsdToNumber,
  serializeWorkloadBaseline,
} from "./precision";

export const RECOMMENDATION_EVAL_DISCLAIMER =
  "Model tier placements are directional starting points based on public benchmarks and official documentation (verified 2026-12-18). Cheaper models never guarantee identical output quality—always validate against a representative evaluation dataset before migrating production traffic.";

const TIER_RANK: Record<QualityTier, number> = {
  economy: 1,
  capable: 2,
  frontier: 3,
};

const REQUIRED_MIN_TIER_RANK: Record<QualityRequirement, number> = {
  cheapest_that_works: 1,
  good_enough: 2,
  must_stay_frontier: 3,
};

const EVIDENCE_RANK: Record<Exclude<EvidenceConfidence, "pending_research">, number> =
  {
    provisional: 1,
    evidence_backed: 2,
  };

function meetsQualityRequirement(
  tier: QualityTier,
  requirement: QualityRequirement,
): boolean {
  return TIER_RANK[tier] >= REQUIRED_MIN_TIER_RANK[requirement];
}

export function computeSavingsPercentage(
  baselinePicoUsd: bigint,
  savingsPicoUsd: bigint,
): number {
  if (baselinePicoUsd <= 0n || savingsPicoUsd <= 0n) {
    return 0;
  }
  // Scale to 4 decimal places (basis points * 100) via BigInt before Number conversion.
  const scaled = Number((savingsPicoUsd * 1_000_000n) / baselinePicoUsd);
  return scaled / 10_000;
}

function compareStringsAscii(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Deterministic quality-aware model recommendation engine for a single workload.
 * Evaluates all task-placed catalog models against quality tier, pricing,
 * GA availability, combined context window, max output cap, and long-context
 * thresholds, then ranks up to 3 strictly cheaper eligible alternatives.
 */
export function recommendWorkloadModels(
  input: unknown,
): RecommendationResponse {
  const baselineRes = calculateWorkloadBaseline(input);
  if (!baselineRes.ok) {
    return { ok: false, issues: baselineRes.issues };
  }

  const workload = input as {
    id: string;
    name?: string;
    providerId: string;
    modelId: string;
    requestsPerMonth: number;
    avgInputTokens: number;
    avgOutputTokens: number;
    taskType: WorkloadRecommendationResult["taskType"];
    qualityRequirement: WorkloadRecommendationResult["qualityRequirement"];
    repeatedPrefixPercent: number;
    batchEligiblePercent: number;
  };
  const currentBaseline = baselineRes.data;
  const currentPlacement = getModelTaskPlacement(
    currentBaseline.providerId,
    currentBaseline.modelId,
    workload.taskType,
  );

  const currentModelTaskTier = currentPlacement?.tier ?? null;
  const currentModelEvidenceStatus = currentPlacement?.evidenceStatus ?? null;

  let currentModelMeetsQualityRequirement = false;
  let qualityMismatchWarning: string | null = null;

  if (!currentPlacement) {
    qualityMismatchWarning = `${currentBaseline.displayName} has no verified quality placement for ${workload.taskType}; confirm task suitability before relying on it.`;
  } else if (currentPlacement.evidenceStatus === "pending_research") {
    qualityMismatchWarning = `${currentBaseline.displayName} is marked pending research for ${workload.taskType} and is not verified for ${workload.qualityRequirement}.`;
  } else if (
    !meetsQualityRequirement(currentPlacement.tier, workload.qualityRequirement)
  ) {
    currentModelMeetsQualityRequirement = false;
    qualityMismatchWarning = `Current model ${currentBaseline.displayName} is ${currentPlacement.tier}-tier for ${workload.taskType}, which does not meet your "${workload.qualityRequirement}" requirement.`;
  } else {
    currentModelMeetsQualityRequirement = true;
  }

  const taskPlacements = getPlacementsForTask(workload.taskType);
  const rejectedCandidateSummary: { modelId: string; reason: string }[] = [];
  const eligibleAlternatives: RecommendationAlternative[] = [];

  for (const placement of taskPlacements) {
    const isCurrentModel =
      placement.providerId === currentBaseline.providerId &&
      placement.modelId === currentBaseline.modelId;
    if (isCurrentModel) {
      continue;
    }

    if (placement.evidenceStatus === "pending_research") {
      rejectedCandidateSummary.push({
        modelId: placement.modelId,
        reason: "Excluded: task placement is marked pending research.",
      });
      continue;
    }

    if (!meetsQualityRequirement(placement.tier, workload.qualityRequirement)) {
      rejectedCandidateSummary.push({
        modelId: placement.modelId,
        reason: `Excluded: ${placement.tier} tier does not satisfy ${workload.qualityRequirement}.`,
      });
      continue;
    }

    const catalogModel = getModelById(placement.providerId, placement.modelId);
    if (!catalogModel || !catalogModel.calculationReady) {
      rejectedCandidateSummary.push({
        modelId: placement.modelId,
        reason: "Excluded: pricing entry is missing or not calculation-ready.",
      });
      continue;
    }

    if (catalogModel.releaseStatus !== "ga") {
      rejectedCandidateSummary.push({
        modelId: placement.modelId,
        reason: `Excluded: release status is ${catalogModel.releaseStatus} (non-GA).`,
      });
      continue;
    }

    const limitCheck = resolveModelLimitsAndRates(
      {
        ...workload,
        providerId: catalogModel.providerId,
        modelId: catalogModel.modelId,
      },
      catalogModel,
    );
    if (!limitCheck.ok) {
      rejectedCandidateSummary.push({
        modelId: placement.modelId,
        reason: limitCheck.issues.map((issue) => issue.message).join(" "),
      });
      continue;
    }

    const candidateBaseline = calculateWorkloadBaseline({
      ...workload,
      providerId: catalogModel.providerId,
      modelId: catalogModel.modelId,
    });
    if (!candidateBaseline.ok) {
      rejectedCandidateSummary.push({
        modelId: placement.modelId,
        reason: candidateBaseline.issues.map((i) => i.message).join(" "),
      });
      continue;
    }

    const candidateMonthlyPico = candidateBaseline.data.monthlyTotalCostPicoUsd;
    if (candidateMonthlyPico >= currentBaseline.monthlyTotalCostPicoUsd) {
      rejectedCandidateSummary.push({
        modelId: placement.modelId,
        reason:
          "Excluded: estimated monthly cost is equal to or higher than the current model.",
      });
      continue;
    }

    const monthlySavingsPicoUsd =
      currentBaseline.monthlyTotalCostPicoUsd - candidateMonthlyPico;
    const annualSavingsPicoUsd =
      currentBaseline.annualTotalCostPicoUsd -
      candidateBaseline.data.annualTotalCostPicoUsd;
    const outputLimitVerified = catalogModel.maxOutputTokens !== null;
    const recommendationConfidence: RecommendationConfidence =
      placement.evidenceStatus === "evidence_backed" && outputLimitVerified
        ? "verified"
        : "provisional";

    const provider = getProviderById(catalogModel.providerId);
    const unverifiedOutputNote = !outputLimitVerified
      ? " Note: maximum output token cap is unverified in official provider docs."
      : "";

    eligibleAlternatives.push({
      rank: 0,
      providerId: catalogModel.providerId,
      providerDisplayName: provider?.displayName ?? catalogModel.providerId,
      modelId: catalogModel.modelId,
      displayName: catalogModel.displayName,
      taskQualityTier: placement.tier,
      evidenceStatus: placement.evidenceStatus,
      recommendationConfidence,
      outputLimitVerified,
      pricingTierApplied: candidateBaseline.data.pricingTierApplied,
      effectiveInputPricePer1M: candidateBaseline.data.effectiveInputPricePer1M,
      effectiveOutputPricePer1M:
        candidateBaseline.data.effectiveOutputPricePer1M,
      pricingVerifiedAt: catalogModel.verifiedAt,
      estimatedMonthlyCostPicoUsd: candidateMonthlyPico,
      estimatedAnnualCostPicoUsd: candidateBaseline.data.annualTotalCostPicoUsd,
      monthlySavingsPicoUsd,
      annualSavingsPicoUsd,
      estimatedMonthlyCostUsd: candidateBaseline.data.monthlyTotalCostUsd,
      estimatedAnnualCostUsd: candidateBaseline.data.annualTotalCostUsd,
      monthlySavingsUsd: picoUsdToNumber(monthlySavingsPicoUsd),
      annualSavingsUsd: picoUsdToNumber(annualSavingsPicoUsd),
      savingsPercentage: computeSavingsPercentage(
        currentBaseline.monthlyTotalCostPicoUsd,
        monthlySavingsPicoUsd,
      ),
      reason: `${placement.reasoning} (${
        recommendationConfidence === "verified"
          ? "verified compatibility & evidence"
          : "provisional recommendation"
      }).`,
      qualityTradeOffs: placement.tradeOffs,
      limitations: `${placement.limitations}${unverifiedOutputNote}`,
      migrationConsiderations: placement.migrationConsiderations,
    });
  }

  eligibleAlternatives.sort((a, b) => {
    if (a.estimatedMonthlyCostPicoUsd !== b.estimatedMonthlyCostPicoUsd) {
      return a.estimatedMonthlyCostPicoUsd < b.estimatedMonthlyCostPicoUsd
        ? -1
        : 1;
    }
    const confA = a.recommendationConfidence === "verified" ? 2 : 1;
    const confB = b.recommendationConfidence === "verified" ? 2 : 1;
    if (confA !== confB) {
      return confB - confA;
    }
    const evA = EVIDENCE_RANK[a.evidenceStatus];
    const evB = EVIDENCE_RANK[b.evidenceStatus];
    if (evA !== evB) {
      return evB - evA;
    }
    const tierA = TIER_RANK[a.taskQualityTier];
    const tierB = TIER_RANK[b.taskQualityTier];
    if (tierA !== tierB) {
      return tierB - tierA;
    }
    const providerCmp = compareStringsAscii(a.providerId, b.providerId);
    if (providerCmp !== 0) {
      return providerCmp;
    }
    return compareStringsAscii(a.modelId, b.modelId);
  });

  const rankedEligible = eligibleAlternatives.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
  const topThree = rankedEligible.slice(0, 3);

  // Safeguard: never auto-apply a provisional candidate (e.g. provisional evidence
  // or unverified maxOutputTokens) to the primary recommended plan.
  const recommendedModel =
    rankedEligible.find(
      (candidate) => candidate.recommendationConfidence === "verified",
    ) ?? null;
  const recommendedAction =
    recommendedModel !== null ? "switch_model" : "retain_current";

  const primaryMonthlyCostPicoUsd = recommendedModel
    ? recommendedModel.estimatedMonthlyCostPicoUsd
    : currentBaseline.monthlyTotalCostPicoUsd;

  const bestProvisionalAlternative =
    rankedEligible.find(
      (candidate) =>
        candidate.recommendationConfidence === "provisional" &&
        candidate.estimatedMonthlyCostPicoUsd < primaryMonthlyCostPicoUsd,
    ) ?? null;

  const provisionalAdditionalMonthlySavingsPicoUsd = bestProvisionalAlternative
    ? primaryMonthlyCostPicoUsd -
      bestProvisionalAlternative.estimatedMonthlyCostPicoUsd
    : 0n;
  const provisionalAdditionalAnnualSavingsPicoUsd =
    provisionalAdditionalMonthlySavingsPicoUsd * 12n;

  const provisionalCount = rankedEligible.filter(
    (c) => c.recommendationConfidence === "provisional",
  ).length;
  const verifiedCount = rankedEligible.filter(
    (c) => c.recommendationConfidence === "verified",
  ).length;

  let fewerAlternativesReason: string | null = null;
  if (topThree.length === 0) {
    fewerAlternativesReason =
      currentBaseline.monthlyTotalCostPicoUsd === 0n
        ? "Baseline cost is $0.00, so no strictly cheaper alternative exists."
        : `No eligible catalog model for ${workload.taskType} (${workload.qualityRequirement}) is strictly cheaper than ${currentBaseline.displayName} while meeting context and output limits; retaining current model.`;
  } else if (verifiedCount === 0 && provisionalCount > 0) {
    fewerAlternativesReason = `No verified cheaper alternative qualifies for ${workload.taskType} (${workload.qualityRequirement}); retaining ${currentBaseline.displayName} in the primary plan while ${provisionalCount} provisional ${
      provisionalCount === 1 ? "alternative remains" : "alternatives remain"
    } listed separately for evaluation.`;
  } else if (topThree.length < 3) {
    fewerAlternativesReason = `Only ${topThree.length} eligible ${
      topThree.length === 1 ? "alternative meets" : "alternatives meet"
    } the ${workload.qualityRequirement} requirement, compatibility limits, and strictly lower cost for ${workload.taskType}.`;
  }

  return {
    ok: true,
    data: {
      workloadId: currentBaseline.workloadId,
      ...(currentBaseline.workloadName !== undefined
        ? { workloadName: currentBaseline.workloadName }
        : {}),
      taskType: workload.taskType,
      qualityRequirement: workload.qualityRequirement,
      currentBaseline,
      currentModelTaskTier,
      currentModelEvidenceStatus,
      currentModelMeetsQualityRequirement,
      qualityMismatchWarning,
      recommendedAction,
      recommendedModel,
      alternatives: topThree,
      bestProvisionalAlternative,
      provisionalAdditionalMonthlySavingsPicoUsd,
      provisionalAdditionalAnnualSavingsPicoUsd,
      provisionalAdditionalMonthlySavingsUsd: picoUsdToNumber(
        provisionalAdditionalMonthlySavingsPicoUsd,
      ),
      provisionalAdditionalAnnualSavingsUsd: picoUsdToNumber(
        provisionalAdditionalAnnualSavingsPicoUsd,
      ),
      fewerAlternativesReason,
      rejectedCandidateSummary,
      evaluationDisclaimer: RECOMMENDATION_EVAL_DISCLAIMER,
    },
  };
}

export function recommendPortfolioModels(
  inputs: unknown,
): PortfolioRecommendationResponse {
  const parsedList = WorkloadListSchema.safeParse(inputs);
  if (!parsedList.success) {
    return {
      ok: false,
      issues: parsedList.error.issues.map((issue) => ({
        code: "INVALID_WORKLOAD_LIST",
        ...(issue.path.length > 0 ? { field: issue.path.map(String).join(".") } : {}),
        message: issue.message,
      })),
    };
  }

  const workloadResults: WorkloadRecommendationResult[] = [];
  const allIssues: BaselineEngineIssue[] = [];

  for (const item of parsedList.data) {
    const rec = recommendWorkloadModels(item);
    if (!rec.ok) {
      allIssues.push(...rec.issues);
    } else {
      workloadResults.push(rec.data);
    }
  }

  if (allIssues.length > 0) {
    return { ok: false, issues: allIssues };
  }

  let totalBaselineMonthlyCostPicoUsd = 0n;
  let totalRecommendedMonthlyCostPicoUsd = 0n;
  let totalProvisionalAdditionalMonthlySavingsPicoUsd = 0n;

  for (const row of workloadResults) {
    totalBaselineMonthlyCostPicoUsd += row.currentBaseline.monthlyTotalCostPicoUsd;
    totalRecommendedMonthlyCostPicoUsd += row.recommendedModel
      ? row.recommendedModel.estimatedMonthlyCostPicoUsd
      : row.currentBaseline.monthlyTotalCostPicoUsd;
    totalProvisionalAdditionalMonthlySavingsPicoUsd +=
      row.provisionalAdditionalMonthlySavingsPicoUsd;
  }

  const totalMonthlySavingsPicoUsd =
    totalBaselineMonthlyCostPicoUsd - totalRecommendedMonthlyCostPicoUsd;
  const totalAnnualSavingsPicoUsd = totalMonthlySavingsPicoUsd * 12n;
  const totalProvisionalAdditionalAnnualSavingsPicoUsd =
    totalProvisionalAdditionalMonthlySavingsPicoUsd * 12n;

  return {
    ok: true,
    data: {
      workloads: workloadResults,
      totalBaselineMonthlyCostPicoUsd,
      totalRecommendedMonthlyCostPicoUsd,
      totalMonthlySavingsPicoUsd,
      totalAnnualSavingsPicoUsd,
      totalBaselineMonthlyCostUsd: picoUsdToNumber(
        totalBaselineMonthlyCostPicoUsd,
      ),
      totalRecommendedMonthlyCostUsd: picoUsdToNumber(
        totalRecommendedMonthlyCostPicoUsd,
      ),
      totalMonthlySavingsUsd: picoUsdToNumber(totalMonthlySavingsPicoUsd),
      totalAnnualSavingsUsd: picoUsdToNumber(totalAnnualSavingsPicoUsd),
      totalSavingsPercentage: computeSavingsPercentage(
        totalBaselineMonthlyCostPicoUsd,
        totalMonthlySavingsPicoUsd,
      ),
      totalProvisionalAdditionalMonthlySavingsPicoUsd,
      totalProvisionalAdditionalAnnualSavingsPicoUsd,
      totalProvisionalAdditionalMonthlySavingsUsd: picoUsdToNumber(
        totalProvisionalAdditionalMonthlySavingsPicoUsd,
      ),
      totalProvisionalAdditionalAnnualSavingsUsd: picoUsdToNumber(
        totalProvisionalAdditionalAnnualSavingsPicoUsd,
      ),
      evaluationDisclaimer: RECOMMENDATION_EVAL_DISCLAIMER,
    },
  };
}

function serializeAlternative(
  alt: RecommendationAlternative,
): SerializedRecommendationAlternative {
  return {
    rank: alt.rank,
    providerId: alt.providerId,
    providerDisplayName: alt.providerDisplayName,
    modelId: alt.modelId,
    displayName: alt.displayName,
    taskQualityTier: alt.taskQualityTier,
    evidenceStatus: alt.evidenceStatus,
    recommendationConfidence: alt.recommendationConfidence,
    outputLimitVerified: alt.outputLimitVerified,
    pricingTierApplied: alt.pricingTierApplied,
    effectiveInputPricePer1M: alt.effectiveInputPricePer1M,
    effectiveOutputPricePer1M: alt.effectiveOutputPricePer1M,
    pricingVerifiedAt: alt.pricingVerifiedAt,
    estimatedMonthlyCostPicoUsd: alt.estimatedMonthlyCostPicoUsd.toString(),
    estimatedAnnualCostPicoUsd: alt.estimatedAnnualCostPicoUsd.toString(),
    monthlySavingsPicoUsd: alt.monthlySavingsPicoUsd.toString(),
    annualSavingsPicoUsd: alt.annualSavingsPicoUsd.toString(),
    estimatedMonthlyCostUsdExact: picoUsdToDecimalString(
      alt.estimatedMonthlyCostPicoUsd,
    ),
    estimatedAnnualCostUsdExact: picoUsdToDecimalString(
      alt.estimatedAnnualCostPicoUsd,
    ),
    monthlySavingsUsdExact: picoUsdToDecimalString(alt.monthlySavingsPicoUsd),
    annualSavingsUsdExact: picoUsdToDecimalString(alt.annualSavingsPicoUsd),
    estimatedMonthlyCostUsd: alt.estimatedMonthlyCostUsd,
    estimatedAnnualCostUsd: alt.estimatedAnnualCostUsd,
    monthlySavingsUsd: alt.monthlySavingsUsd,
    annualSavingsUsd: alt.annualSavingsUsd,
    savingsPercentage: alt.savingsPercentage,
    reason: alt.reason,
    qualityTradeOffs: alt.qualityTradeOffs,
    limitations: alt.limitations,
    migrationConsiderations: alt.migrationConsiderations,
  };
}

export function serializeWorkloadRecommendation(
  result: WorkloadRecommendationResult,
): SerializedWorkloadRecommendationResult {
  return {
    workloadId: result.workloadId,
    ...(result.workloadName !== undefined
      ? { workloadName: result.workloadName }
      : {}),
    taskType: result.taskType,
    qualityRequirement: result.qualityRequirement,
    currentBaseline: serializeWorkloadBaseline(result.currentBaseline),
    currentModelTaskTier: result.currentModelTaskTier,
    currentModelEvidenceStatus: result.currentModelEvidenceStatus,
    currentModelMeetsQualityRequirement:
      result.currentModelMeetsQualityRequirement,
    qualityMismatchWarning: result.qualityMismatchWarning,
    recommendedAction: result.recommendedAction,
    recommendedModel: result.recommendedModel
      ? serializeAlternative(result.recommendedModel)
      : null,
    alternatives: result.alternatives.map(serializeAlternative),
    bestProvisionalAlternative: result.bestProvisionalAlternative
      ? serializeAlternative(result.bestProvisionalAlternative)
      : null,
    provisionalAdditionalMonthlySavingsPicoUsd:
      result.provisionalAdditionalMonthlySavingsPicoUsd.toString(),
    provisionalAdditionalAnnualSavingsPicoUsd:
      result.provisionalAdditionalAnnualSavingsPicoUsd.toString(),
    provisionalAdditionalMonthlySavingsUsdExact: picoUsdToDecimalString(
      result.provisionalAdditionalMonthlySavingsPicoUsd,
    ),
    provisionalAdditionalAnnualSavingsUsdExact: picoUsdToDecimalString(
      result.provisionalAdditionalAnnualSavingsPicoUsd,
    ),
    provisionalAdditionalMonthlySavingsUsd:
      result.provisionalAdditionalMonthlySavingsUsd,
    provisionalAdditionalAnnualSavingsUsd:
      result.provisionalAdditionalAnnualSavingsUsd,
    fewerAlternativesReason: result.fewerAlternativesReason,
    rejectedCandidateSummary: result.rejectedCandidateSummary,
    evaluationDisclaimer: result.evaluationDisclaimer,
  };
}

export function serializePortfolioRecommendations(
  result: PortfolioRecommendationResult,
): SerializedPortfolioRecommendationResult {
  return {
    workloads: result.workloads.map(serializeWorkloadRecommendation),
    totalBaselineMonthlyCostPicoUsd:
      result.totalBaselineMonthlyCostPicoUsd.toString(),
    totalRecommendedMonthlyCostPicoUsd:
      result.totalRecommendedMonthlyCostPicoUsd.toString(),
    totalMonthlySavingsPicoUsd: result.totalMonthlySavingsPicoUsd.toString(),
    totalAnnualSavingsPicoUsd: result.totalAnnualSavingsPicoUsd.toString(),
    totalBaselineMonthlyCostUsdExact: picoUsdToDecimalString(
      result.totalBaselineMonthlyCostPicoUsd,
    ),
    totalRecommendedMonthlyCostUsdExact: picoUsdToDecimalString(
      result.totalRecommendedMonthlyCostPicoUsd,
    ),
    totalMonthlySavingsUsdExact: picoUsdToDecimalString(
      result.totalMonthlySavingsPicoUsd,
    ),
    totalAnnualSavingsUsdExact: picoUsdToDecimalString(
      result.totalAnnualSavingsPicoUsd,
    ),
    totalBaselineMonthlyCostUsd: result.totalBaselineMonthlyCostUsd,
    totalRecommendedMonthlyCostUsd: result.totalRecommendedMonthlyCostUsd,
    totalMonthlySavingsUsd: result.totalMonthlySavingsUsd,
    totalAnnualSavingsUsd: result.totalAnnualSavingsUsd,
    totalSavingsPercentage: result.totalSavingsPercentage,
    totalProvisionalAdditionalMonthlySavingsPicoUsd:
      result.totalProvisionalAdditionalMonthlySavingsPicoUsd.toString(),
    totalProvisionalAdditionalAnnualSavingsPicoUsd:
      result.totalProvisionalAdditionalAnnualSavingsPicoUsd.toString(),
    totalProvisionalAdditionalMonthlySavingsUsdExact: picoUsdToDecimalString(
      result.totalProvisionalAdditionalMonthlySavingsPicoUsd,
    ),
    totalProvisionalAdditionalAnnualSavingsUsdExact: picoUsdToDecimalString(
      result.totalProvisionalAdditionalAnnualSavingsPicoUsd,
    ),
    totalProvisionalAdditionalMonthlySavingsUsd:
      result.totalProvisionalAdditionalMonthlySavingsUsd,
    totalProvisionalAdditionalAnnualSavingsUsd:
      result.totalProvisionalAdditionalAnnualSavingsUsd,
    evaluationDisclaimer: result.evaluationDisclaimer,
  };
}
