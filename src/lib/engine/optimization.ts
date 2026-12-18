import { calculateWorkloadBaseline } from "@/lib/engine/baseline";
import { resolveModelLimitsAndRates } from "@/lib/engine/limits";
import {
  calculateTokenCostPicoUsd,
  picoUsdToDecimalString,
  picoUsdToNumber,
  pricePer1MToMicroUsd,
} from "@/lib/engine/precision";
import {
  computeSavingsPercentage,
  recommendWorkloadModels,
  serializeWorkloadRecommendation,
} from "@/lib/engine/recommendations";
import {
  computeSegmentStandardCostPicoUsd,
  partitionSegmentByAsyncEligibility,
  resolveBatchAndOffPeakRates,
} from "@/lib/engine/strategies/batch";
import { evaluateSegmentPromptCaching } from "@/lib/engine/strategies/caching";
import { buildCommittedCapacityScenario } from "@/lib/engine/strategies/committed-capacity";
import { evaluateModelDowngradeCandidates } from "@/lib/engine/strategies/downgrade";
import { evaluateRoutingAllocation } from "@/lib/engine/strategies/routing";
import { getModelById } from "@/lib/pricing/catalog";
import { WorkloadListSchema } from "@/lib/validation/workload";
import type { BaselineEngineIssue } from "@/types/engine";
import type {
  AllocationPlanKind,
  AppliedOptimizationStrategy,
  OptimizationOptions,
  OptimizationStrategyId,
  PortfolioOptimizationResponse,
  PortfolioOptimizationResult,
  RejectedOptimizationStrategy,
  ResolvedOptimizationOptions,
  RoutingScenarioComparison,
  SerializedAppliedOptimizationStrategy,
  SerializedCommittedCapacityScenario,
  SerializedPortfolioOptimizationResult,
  SerializedRoutingScenarioComparison,
  SerializedStrategySavingsBreakdown,
  SerializedTrafficAllocationSegment,
  SerializedWorkloadOptimizationResult,
  StrategySavingsBreakdown,
  TrafficAllocationSegment,
  WorkloadOptimizationResponse,
  WorkloadOptimizationResult,
} from "@/types/optimization";
import type { ModelPricingEntry } from "@/types/pricing";
import type { Workload } from "@/types/workload";

export const DEFAULT_OPTIMIZATION_OPTIONS: ResolvedOptimizationOptions = {
  easyRequestPercent: 40,
  cacheHitRatePercent: 80,
  cacheTtlTier: "short_ttl",
  cacheStorageHoursPerMonth: 720,
  deepseekOffPeakSharePercent: 50,
  allowModelDowngrade: true,
  allowMultiTierRouting: true,
};

export const PIPELINE_ORDER_DISCLOSURE =
  "Optimization pipeline order: (1) verified baseline, (2) quality-aware allocation plans (retain current, verified full downgrade, and multi-tier routing evaluated as mutually exclusive plans), (3) per-segment non-greedy evaluation of prompt caching and Batch API / DeepSeek off-peak UTC scheduling honoring non-stacking rules, (4) exact incremental telescoping attribution, and (5) separate hypothetical 20% Meterline committed-capacity comparison.";

function validateAndResolveOptions(
  options?: OptimizationOptions,
):
  | { readonly ok: true; readonly data: ResolvedOptimizationOptions }
  | { readonly ok: false; readonly issues: readonly BaselineEngineIssue[] } {
  const issues: BaselineEngineIssue[] = [];
  const merged: ResolvedOptimizationOptions = {
    easyRequestPercent:
      options?.easyRequestPercent ??
      DEFAULT_OPTIMIZATION_OPTIONS.easyRequestPercent,
    cacheHitRatePercent:
      options?.cacheHitRatePercent ??
      DEFAULT_OPTIMIZATION_OPTIONS.cacheHitRatePercent,
    cacheTtlTier:
      options?.cacheTtlTier ?? DEFAULT_OPTIMIZATION_OPTIONS.cacheTtlTier,
    cacheStorageHoursPerMonth:
      options?.cacheStorageHoursPerMonth ??
      DEFAULT_OPTIMIZATION_OPTIONS.cacheStorageHoursPerMonth,
    deepseekOffPeakSharePercent:
      options?.deepseekOffPeakSharePercent ??
      DEFAULT_OPTIMIZATION_OPTIONS.deepseekOffPeakSharePercent,
    allowModelDowngrade:
      options?.allowModelDowngrade ??
      DEFAULT_OPTIMIZATION_OPTIONS.allowModelDowngrade,
    allowMultiTierRouting:
      options?.allowMultiTierRouting ??
      DEFAULT_OPTIMIZATION_OPTIONS.allowMultiTierRouting,
  };

  const checkPercent = (val: number, field: string) => {
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      issues.push({
        code: "INVALID_WORKLOAD",
        field,
        message: `${field} must be a finite number between 0 and 100 (received ${String(
          val,
        )}).`,
      });
    }
  };

  checkPercent(merged.easyRequestPercent, "easyRequestPercent");
  checkPercent(merged.cacheHitRatePercent, "cacheHitRatePercent");
  checkPercent(
    merged.deepseekOffPeakSharePercent,
    "deepseekOffPeakSharePercent",
  );

  if (
    !Number.isSafeInteger(merged.cacheStorageHoursPerMonth) ||
    merged.cacheStorageHoursPerMonth < 0 ||
    merged.cacheStorageHoursPerMonth > 744
  ) {
    issues.push({
      code: "INVALID_WORKLOAD",
      field: "cacheStorageHoursPerMonth",
      message: `cacheStorageHoursPerMonth must be an integer between 0 and 744 hours (received ${String(
        merged.cacheStorageHoursPerMonth,
      )}).`,
    });
  }

  if (
    merged.cacheTtlTier !== "short_ttl" &&
    merged.cacheTtlTier !== "long_ttl"
  ) {
    issues.push({
      code: "INVALID_WORKLOAD",
      field: "cacheTtlTier",
      message: `cacheTtlTier must be "short_ttl" or "long_ttl".`,
    });
  }

  return issues.length > 0
    ? { ok: false, issues }
    : { ok: true, data: merged };
}

interface SegmentOptimizationOutcome {
  readonly segment: TrafficAllocationSegment;
  readonly batchSavingsPicoUsd: bigint;
  readonly deepseekOffPeakSavingsPicoUsd: bigint;
  readonly cachingSavingsPicoUsd: bigint;
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
  readonly cacheRejectedReason: string | null;
  readonly batchRejectedReason: string | null;
}

/**
 * Evaluates all valid discount modes (none, cache-only, batch/off-peak-only,
 * and stacked or segregated batch+cache) on a homogeneous request slice and
 * picks the lowest non-double-counting total cost.
 */
function optimizeSingleSegment(params: {
  readonly workload: Workload;
  readonly model: ModelPricingEntry;
  readonly segmentRequests: bigint;
  readonly segmentRole: "primary" | "routed_easy" | "hard_retained";
  readonly segmentLabel: string;
  readonly options: ResolvedOptimizationOptions;
}): SegmentOptimizationOutcome {
  const {
    workload,
    model,
    segmentRequests,
    segmentRole,
    segmentLabel,
    options,
  } = params;

  const limitRes = resolveModelLimitsAndRates(
    {
      ...workload,
      providerId: model.providerId,
      modelId: model.modelId,
    },
    model,
  );
  if (!limitRes.ok) {
    throw new Error(limitRes.issues.map((i) => i.message).join(" "));
  }

  const stdIn = limitRes.effectiveInputPricePer1M;
  const stdOut = limitRes.effectiveOutputPricePer1M;
  const uncachedCostPicoUsd = computeSegmentStandardCostPicoUsd(
    workload,
    segmentRequests,
    stdIn,
    stdOut,
  );

  const partition = partitionSegmentByAsyncEligibility(
    segmentRequests,
    workload,
    model,
    options,
  );
  const rateRes = resolveBatchAndOffPeakRates(workload, model);
  if (!rateRes.ok) {
    throw new Error(rateRes.reason);
  }
  const rates = rateRes.data;

  const assumptions: string[] = [...limitRes.assumptions];
  const limitations: string[] = [];

  let batchRejectedReason: string | null = null;
  if (workload.batchEligiblePercent <= 0) {
    batchRejectedReason = "Workload specifies 0% batch-eligible traffic.";
  } else if (rates.batchRejectionReason && model.providerId !== "deepseek") {
    batchRejectedReason = rates.batchRejectionReason;
  } else if (
    model.providerId === "deepseek" &&
    partition.asyncCandidateRequests === 0n
  ) {
    batchRejectedReason =
      "Configured DeepSeek off-peak schedulable share is 0%; no traffic moved to off-peak UTC windows.";
  }

  // Evaluate Candidate 1: Baseline (none)
  interface CandidateMode {
    readonly costPicoUsd: bigint;
    readonly costAfterBatchOrOffPeakPicoUsd: bigint;
    readonly batchApplied: boolean;
    readonly deepseekOffPeakApplied: boolean;
    readonly cacheAppliedToRealtime: boolean;
    readonly cacheAppliedToBatchOrOffPeak: boolean;
    readonly assumptions: readonly string[];
    readonly limitations: readonly string[];
  }

  const modes: CandidateMode[] = [
    {
      costPicoUsd: uncachedCostPicoUsd,
      costAfterBatchOrOffPeakPicoUsd: uncachedCostPicoUsd,
      batchApplied: false,
      deepseekOffPeakApplied: false,
      cacheAppliedToRealtime: false,
      cacheAppliedToBatchOrOffPeak: false,
      assumptions: [],
      limitations: [],
    },
  ];

  // Evaluate Candidate 2: Cache only across full segmentRequests
  const fullCacheEval = evaluateSegmentPromptCaching({
    workload,
    model,
    segmentRequests,
    options,
  });
  let cacheRejectedReason: string | null = fullCacheEval.rejectionReason;

  if (fullCacheEval.eligible) {
    modes.push({
      costPicoUsd: fullCacheEval.cachedTotalCostPicoUsd,
      costAfterBatchOrOffPeakPicoUsd: uncachedCostPicoUsd,
      batchApplied: false,
      deepseekOffPeakApplied: false,
      cacheAppliedToRealtime: true,
      cacheAppliedToBatchOrOffPeak: false,
      assumptions: fullCacheEval.assumptions,
      limitations: fullCacheEval.limitations,
    });
  }

  // Evaluate Candidate 3 & 4: Batch API or DeepSeek Off-Peak (with compatible caching)
  if (
    partition.asyncCandidateRequests > 0n &&
    ((partition.mode === "batch_api" &&
      rates.batchSupported &&
      rates.batchInputPer1M !== null &&
      rates.batchOutputPer1M !== null) ||
      (partition.mode === "deepseek_off_peak" &&
        rates.deepseekOffPeakSupported &&
        rates.offPeakInputPer1M !== null &&
        rates.offPeakOutputPer1M !== null))
  ) {
    const asyncIn =
      partition.mode === "batch_api"
        ? rates.batchInputPer1M!
        : rates.offPeakInputPer1M!;
    const asyncOut =
      partition.mode === "batch_api"
        ? rates.batchOutputPer1M!
        : rates.offPeakOutputPer1M!;

    const asyncUncachedCost = computeSegmentStandardCostPicoUsd(
      workload,
      partition.asyncCandidateRequests,
      asyncIn,
      asyncOut,
    );
    const realtimeUncachedCost = computeSegmentStandardCostPicoUsd(
      workload,
      partition.realtimeRequests,
      stdIn,
      stdOut,
    );
    const asyncOnlyTotal = asyncUncachedCost + realtimeUncachedCost;

    const asyncAssumptions: string[] = [];
    const asyncLimitations: string[] = [];
    if (partition.mode === "batch_api") {
      asyncAssumptions.push(
        `Applies verified Batch API rates ($${asyncIn}/1M in, $${asyncOut}/1M out) strictly to ${partition.asyncCandidateRequests.toLocaleString(
          "en-US",
        )} batch-eligible requests (${workload.batchEligiblePercent}%).`,
      );
      asyncLimitations.push(
        `Batch processing introduces async turnaround latency (typically up to 24h; Groq up to 7d): ${model.batchNotes}`,
      );
    } else {
      asyncAssumptions.push(
        `DeepSeek lacks a Batch API endpoint; models ${options.deepseekOffPeakSharePercent}% of batchable traffic (${partition.asyncCandidateRequests.toLocaleString(
          "en-US",
        )} of ${partition.rawBatchEligibleRequests.toLocaleString(
          "en-US",
        )} batch-eligible requests) executing during off-peak UTC windows.`,
      );
      asyncLimitations.push(
        "Requires external job scheduling outside Peak UTC hours (Mon-Fri 01:00-04:00 & 06:00-10:00 UTC, excluding Chinese public holidays).",
      );
    }

    if (asyncOnlyTotal < uncachedCostPicoUsd) {
      // Candidate 3: Async/Off-peak only
      modes.push({
        costPicoUsd: asyncOnlyTotal,
        costAfterBatchOrOffPeakPicoUsd: asyncOnlyTotal,
        batchApplied: partition.mode === "batch_api",
        deepseekOffPeakApplied: partition.mode === "deepseek_off_peak",
        cacheAppliedToRealtime: false,
        cacheAppliedToBatchOrOffPeak: false,
        assumptions: asyncAssumptions,
        limitations: asyncLimitations,
      });

      // Candidate 4: Async/Off-peak combined with caching per provider stacking rules
      const canStackWithAsync =
        partition.mode === "deepseek_off_peak" ||
        (partition.mode === "batch_api" && model.batchStacksWithCache === true);

      const rtCacheEval =
        partition.realtimeRequests > 0n
          ? evaluateSegmentPromptCaching({
              workload,
              model,
              segmentRequests: partition.realtimeRequests,
              options,
              overrideRates: {
                mode: "standard",
                inputPer1M: stdIn,
                outputPer1M: stdOut,
                cacheReadPer1M: model.cachedInputReadPer1M ?? stdIn,
                includeStorageCost: false,
              },
            })
          : null;

      let asyncCacheEval = null;
      if (canStackWithAsync) {
        if (partition.mode === "batch_api") {
          asyncCacheEval = evaluateSegmentPromptCaching({
            workload,
            model,
            segmentRequests: partition.asyncCandidateRequests,
            options,
            overrideRates: {
              mode: "batch_stacked",
              inputPer1M: asyncIn,
              outputPer1M: asyncOut,
              cacheReadPer1M: model.cachedInputReadPer1M ?? asyncIn,
              includeStorageCost: false,
            },
          });
        } else {
          asyncCacheEval = evaluateSegmentPromptCaching({
            workload,
            model,
            segmentRequests: partition.asyncCandidateRequests,
            options,
            overrideRates: {
              mode: "deepseek_off_peak",
              inputPer1M: asyncIn,
              outputPer1M: asyncOut,
              cacheReadPer1M:
                rates.offPeakCacheReadPer1M ??
                model.cachedInputReadPer1M ??
                asyncIn,
              includeStorageCost: false,
            },
          });
        }
      }

      const rtUsesCache = Boolean(
        rtCacheEval?.eligible &&
          rtCacheEval.cachedTotalCostPicoUsd < realtimeUncachedCost,
      );
      const asyncUsesCache = Boolean(
        asyncCacheEval?.eligible &&
          asyncCacheEval.cachedTotalCostPicoUsd < asyncUncachedCost,
      );

      if (rtUsesCache || asyncUsesCache) {
        let storageCostOnce = 0n;
        const storagePerHr = model.cacheWrite?.storagePer1MPerHour ?? null;
        const prefixForStorage =
          (asyncUsesCache ? asyncCacheEval?.cacheablePrefixTokensPerRequest : 0n) ||
          (rtUsesCache ? rtCacheEval?.cacheablePrefixTokensPerRequest : 0n) ||
          0n;

        if (storagePerHr !== null && prefixForStorage > 0n) {
          storageCostOnce = calculateTokenCostPicoUsd(
            prefixForStorage * BigInt(options.cacheStorageHoursPerMonth),
            storagePerHr,
          );
        }

        const rtSliceCost = rtUsesCache
          ? rtCacheEval!.cachedTotalCostPicoUsd
          : realtimeUncachedCost;
        const asyncSliceCost = asyncUsesCache
          ? asyncCacheEval!.cachedTotalCostPicoUsd
          : asyncUncachedCost;
        const combinedCost = rtSliceCost + asyncSliceCost + storageCostOnce;

        if (combinedCost < asyncOnlyTotal) {
          const stackAssumptions = [...asyncAssumptions];
          const stackLimitations = [...asyncLimitations];

          if (rtUsesCache && rtCacheEval) {
            stackAssumptions.push(...rtCacheEval.assumptions);
            stackLimitations.push(...rtCacheEval.limitations);
          }
          if (asyncUsesCache && asyncCacheEval) {
            stackAssumptions.push(...asyncCacheEval.assumptions);
            stackLimitations.push(...asyncCacheEval.limitations);
          }
          if (!canStackWithAsync && model.batchSupport === "supported") {
            stackAssumptions.push(
              model.batchStacksWithCache === false
                ? `${model.displayName} forbids stacking Batch and prompt caching on the same requests; Batch applies strictly to the ${partition.asyncCandidateRequests.toLocaleString(
                    "en-US",
                  )} batch requests and caching applies only to the ${partition.realtimeRequests.toLocaleString(
                    "en-US",
                  )} realtime requests.`
                : `Prompt caching + Batch stacking is unverified for ${model.displayName}; applied conservatively on disjoint traffic slices only.`,
            );
          }

          modes.push({
            costPicoUsd: combinedCost,
            costAfterBatchOrOffPeakPicoUsd: asyncOnlyTotal,
            batchApplied: partition.mode === "batch_api",
            deepseekOffPeakApplied: partition.mode === "deepseek_off_peak",
            cacheAppliedToRealtime: rtUsesCache,
            cacheAppliedToBatchOrOffPeak: asyncUsesCache,
            assumptions: stackAssumptions,
            limitations: stackLimitations,
          });
        }
      } else if (
        partition.mode === "batch_api" &&
        model.batchStacksWithCache !== true &&
        partition.realtimeRequests === 0n &&
        workload.repeatedPrefixPercent > 0
      ) {
        cacheRejectedReason =
          model.batchStacksWithCache === false
            ? `Prompt caching cannot stack with Batch API on ${model.displayName} when 100% of requests use Batch API (batch discount already covers both input and output tokens at lower total cost).`
            : `Prompt caching + Batch stacking is unverified on ${model.displayName}; skipped when 100% of requests use Batch API.`;
      }
    }
  }

  // Pick minimum cost mode; prefer fewer operational dependencies when tied.
  let bestMode = modes[0]!;
  for (const candidate of modes.slice(1)) {
    if (candidate.costPicoUsd < bestMode.costPicoUsd) {
      bestMode = candidate;
    }
  }

  const batchSavingsPicoUsd = bestMode.batchApplied
    ? uncachedCostPicoUsd - bestMode.costAfterBatchOrOffPeakPicoUsd
    : 0n;
  const deepseekOffPeakSavingsPicoUsd = bestMode.deepseekOffPeakApplied
    ? uncachedCostPicoUsd - bestMode.costAfterBatchOrOffPeakPicoUsd
    : 0n;
  const cachingSavingsPicoUsd =
    bestMode.costAfterBatchOrOffPeakPicoUsd - bestMode.costPicoUsd;

  if (cachingSavingsPicoUsd > 0n) {
    cacheRejectedReason = null;
  }

  assumptions.push(...bestMode.assumptions);
  limitations.push(...bestMode.limitations);

  return {
    segment: {
      segmentLabel,
      segmentRole,
      providerId: model.providerId,
      modelId: model.modelId,
      displayName: model.displayName,
      requestCount: segmentRequests,
      batchOrOffPeakRequests:
        bestMode.batchApplied || bestMode.deepseekOffPeakApplied
          ? partition.asyncCandidateRequests
          : 0n,
      realtimeRequests:
        bestMode.batchApplied || bestMode.deepseekOffPeakApplied
          ? partition.realtimeRequests
          : segmentRequests,
      cacheAppliedToRealtime: bestMode.cacheAppliedToRealtime,
      cacheAppliedToBatchOrOffPeak: bestMode.cacheAppliedToBatchOrOffPeak,
      batchApplied: bestMode.batchApplied,
      deepseekOffPeakApplied: bestMode.deepseekOffPeakApplied,
      uncachedCostPicoUsd,
      costAfterBatchOrOffPeakPicoUsd: bestMode.costAfterBatchOrOffPeakPicoUsd,
      finalOptimizedCostPicoUsd: bestMode.costPicoUsd,
      pricingTierApplied: limitRes.pricingTierApplied,
      pricingVerifiedAt: model.verifiedAt,
    },
    batchSavingsPicoUsd,
    deepseekOffPeakSavingsPicoUsd,
    cachingSavingsPicoUsd,
    assumptions: Array.from(new Set(assumptions)),
    limitations: Array.from(new Set(limitations)),
    cacheRejectedReason,
    batchRejectedReason,
  };
}

interface EvaluatedAllocationPlan {
  readonly kind: AllocationPlanKind;
  readonly targetModel: ModelPricingEntry;
  readonly segments: readonly SegmentOptimizationOutcome[];
  readonly uncachedTotalPicoUsd: bigint;
  readonly finalTotalPicoUsd: bigint;
  readonly planPriority: number; // 1 = retain_current, 2 = model_downgrade, 3 = multi_tier_routing (used ONLY on exact cost tie)
  readonly downgradeReason?: string;
  readonly downgradeTradeOffs?: string;
  readonly downgradeLimitations?: string;
  readonly downgradeMigration?: string;
}

const PLAN_STRATEGY_LABELS: Record<OptimizationStrategyId, string> = {
  model_downgrade: "Quality-Aware Model Downgrade",
  multi_tier_routing: "Multi-Tier Request Routing",
  prompt_caching: "Prompt & Context Caching",
  batch_processing: "Asynchronous Batch Processing",
  deepseek_off_peak: "DeepSeek Off-Peak UTC Scheduling",
  committed_capacity: "Meterline Illustrative Committed Capacity (20%)",
};

/**
 * Complete deterministic optimization engine for a single validated workload.
 * Evaluates compatible model allocation and discount combinations to avoid
 * greedy sub-optima and prevent double-counting.
 */
export function optimizeWorkload(
  input: unknown,
  options?: OptimizationOptions,
): WorkloadOptimizationResponse {
  const optRes = validateAndResolveOptions(options);
  if (!optRes.ok) {
    return { ok: false, issues: optRes.issues };
  }
  const resolvedOptions = optRes.data;

  const baselineRes = calculateWorkloadBaseline(input);
  if (!baselineRes.ok) {
    return { ok: false, issues: baselineRes.issues };
  }
  const baseline = baselineRes.data;

  const recRes = recommendWorkloadModels(input);
  if (!recRes.ok) {
    return { ok: false, issues: recRes.issues };
  }
  const recommendation = recRes.data;

  const workload = input as Workload;
  const currentModel = getModelById(baseline.providerId, baseline.modelId);
  if (!currentModel) {
    return {
      ok: false,
      issues: [
        {
          code: "UNSUPPORTED_MODEL",
          workloadId: baseline.workloadId,
          field: "modelId",
          message: `Current model "${baseline.modelId}" not found.`,
        },
      ],
    };
  }

  const totalRequests = BigInt(workload.requestsPerMonth);
  const candidatePlans: EvaluatedAllocationPlan[] = [];

  // Plan 1: Retain current model + optimal segment discounts
  const currentSeg = optimizeSingleSegment({
    workload,
    model: currentModel,
    segmentRequests: totalRequests,
    segmentRole: "primary",
    segmentLabel: `100% traffic on ${currentModel.displayName}`,
    options: resolvedOptions,
  });
  candidatePlans.push({
    kind: "retain_current",
    targetModel: currentModel,
    segments: [currentSeg],
    uncachedTotalPicoUsd: currentSeg.segment.uncachedCostPicoUsd,
    finalTotalPicoUsd: currentSeg.segment.finalOptimizedCostPicoUsd,
    planPriority: 1,
  });

  // Plan 2: Eligible verified model downgrade candidates + optimal segment discounts
  const downgradeEval = evaluateModelDowngradeCandidates(
    workload,
    recommendation,
    resolvedOptions.allowModelDowngrade,
  );
  for (const candidate of downgradeEval.eligibleCandidates) {
    const seg = optimizeSingleSegment({
      workload,
      model: candidate.model,
      segmentRequests: totalRequests,
      segmentRole: "primary",
      segmentLabel: `100% traffic switched to ${candidate.model.displayName}`,
      options: resolvedOptions,
    });
    candidatePlans.push({
      kind: "model_downgrade",
      targetModel: candidate.model,
      segments: [seg],
      uncachedTotalPicoUsd: seg.segment.uncachedCostPicoUsd,
      finalTotalPicoUsd: seg.segment.finalOptimizedCostPicoUsd,
      planPriority: 2,
      downgradeReason: candidate.placementReason,
      downgradeTradeOffs: candidate.tradeOffs,
      downgradeLimitations: candidate.limitations,
      downgradeMigration: candidate.migrationConsiderations,
    });
  }

  // Plan 3: Multi-tier routing scenario (competing allocation plan)
  const routingAlloc = evaluateRoutingAllocation({
    workload,
    currentModel,
    recommendation,
    options: resolvedOptions,
  });

  let routingScenario: RoutingScenarioComparison;
  if (routingAlloc.eligible && routingAlloc.targetModel) {
    const easySeg = optimizeSingleSegment({
      workload,
      model: routingAlloc.targetModel,
      segmentRequests: routingAlloc.easyRequests,
      segmentRole: "routed_easy",
      segmentLabel: `Easy ${resolvedOptions.easyRequestPercent}% routed to ${routingAlloc.targetModel.displayName}`,
      options: resolvedOptions,
    });
    const hardSeg = optimizeSingleSegment({
      workload,
      model: currentModel,
      segmentRequests: routingAlloc.remainingRequests,
      segmentRole: "hard_retained",
      segmentLabel: `Complex ${100 - resolvedOptions.easyRequestPercent}% retained on ${currentModel.displayName}`,
      options: resolvedOptions,
    });
    const routingSegments =
      routingAlloc.remainingRequests > 0n ? [easySeg, hardSeg] : [easySeg];
    const uncachedCombined =
      easySeg.segment.uncachedCostPicoUsd +
      (routingAlloc.remainingRequests > 0n
        ? hardSeg.segment.uncachedCostPicoUsd
        : 0n);
    const fullOptCombined =
      easySeg.segment.finalOptimizedCostPicoUsd +
      (routingAlloc.remainingRequests > 0n
        ? hardSeg.segment.finalOptimizedCostPicoUsd
        : 0n);

    candidatePlans.push({
      kind: "multi_tier_routing",
      targetModel: routingAlloc.targetModel,
      segments: routingSegments,
      uncachedTotalPicoUsd: uncachedCombined,
      finalTotalPicoUsd: fullOptCombined,
      planPriority: 3,
    });

    const routingSavingsVsBase =
      baseline.monthlyTotalCostPicoUsd - fullOptCombined;
    routingScenario = {
      eligible: true,
      evaluatedInPrimarySelection: true,
      selectedAsPrimaryPlan: false, // Updated after winning plan selection
      targetProviderId: routingAlloc.targetModel.providerId,
      targetModelId: routingAlloc.targetModel.modelId,
      targetDisplayName: routingAlloc.targetModel.displayName,
      easyRequestPercent: resolvedOptions.easyRequestPercent,
      easyRequests: routingAlloc.easyRequests,
      remainingRequests: routingAlloc.remainingRequests,
      uncachedCombinedCostPicoUsd: uncachedCombined,
      fullOptimizedCostPicoUsd: fullOptCombined,
      savingsVsBaselineMonthlyPicoUsd:
        routingSavingsVsBase > 0n ? routingSavingsVsBase : 0n,
      savingsVsBaselineMonthlyUsd: picoUsdToNumber(
        routingSavingsVsBase > 0n ? routingSavingsVsBase : 0n,
      ),
      reason: `Routes ${resolvedOptions.easyRequestPercent}% of traffic to ${routingAlloc.targetModel.displayName} while keeping ${100 - resolvedOptions.easyRequestPercent}% on ${currentModel.displayName}.`,
      assumptions: routingAlloc.assumptions,
      qualityRisks: routingAlloc.qualityRisks,
      productionClassifierImplemented: false,
    };
  } else {
    routingScenario = {
      eligible: false,
      evaluatedInPrimarySelection: resolvedOptions.allowMultiTierRouting,
      selectedAsPrimaryPlan: false,
      targetProviderId: null,
      targetModelId: null,
      targetDisplayName: null,
      easyRequestPercent: resolvedOptions.easyRequestPercent,
      easyRequests: 0n,
      remainingRequests: totalRequests,
      uncachedCombinedCostPicoUsd: baseline.monthlyTotalCostPicoUsd,
      fullOptimizedCostPicoUsd: baseline.monthlyTotalCostPicoUsd,
      savingsVsBaselineMonthlyPicoUsd: 0n,
      savingsVsBaselineMonthlyUsd: 0,
      reason:
        routingAlloc.rejectionReason ??
        "Multi-tier routing did not apply.",
      assumptions: [],
      qualityRisks: [],
      productionClassifierImplemented: false,
    };
  }

  // Pick lowest final cost plan (tie-break by lower migration disruption)
  let winningPlan = candidatePlans[0]!;
  for (const plan of candidatePlans.slice(1)) {
    if (
      plan.finalTotalPicoUsd < winningPlan.finalTotalPicoUsd ||
      (plan.finalTotalPicoUsd === winningPlan.finalTotalPicoUsd &&
        plan.planPriority < winningPlan.planPriority)
    ) {
      winningPlan = plan;
    }
  }

  if (winningPlan.kind === "multi_tier_routing") {
    routingScenario = {
      ...routingScenario,
      selectedAsPrimaryPlan: true,
    };
  }

  // Exact incremental strategy attribution (guaranteed non-negative & exact sum === totalSavings)
  let modelDowngradePicoUsd = 0n;
  let multiTierRoutingPicoUsd = 0n;
  let promptCachingPicoUsd = 0n;
  let batchProcessingPicoUsd = 0n;
  let deepseekOffPeakPicoUsd = 0n;

  const rawDowngradeDelta =
    baseline.monthlyTotalCostPicoUsd - winningPlan.uncachedTotalPicoUsd;

  if (winningPlan.kind === "model_downgrade" && rawDowngradeDelta < 0n) {
    // Switched to an equal/higher list-rate model solely to unlock Batch/Caching discounts.
    modelDowngradePicoUsd = 0n;
    const seg = winningPlan.segments[0]!.segment;
    if (seg.costAfterBatchOrOffPeakPicoUsd < baseline.monthlyTotalCostPicoUsd) {
      const asyncNet =
        baseline.monthlyTotalCostPicoUsd - seg.costAfterBatchOrOffPeakPicoUsd;
      if (seg.batchApplied) {
        batchProcessingPicoUsd = asyncNet;
      } else if (seg.deepseekOffPeakApplied) {
        deepseekOffPeakPicoUsd = asyncNet;
      }
      promptCachingPicoUsd =
        seg.costAfterBatchOrOffPeakPicoUsd - winningPlan.finalTotalPicoUsd;
    } else {
      promptCachingPicoUsd =
        baseline.monthlyTotalCostPicoUsd - winningPlan.finalTotalPicoUsd;
    }
  } else {
    modelDowngradePicoUsd =
      winningPlan.kind === "model_downgrade" ? rawDowngradeDelta : 0n;
    multiTierRoutingPicoUsd =
      winningPlan.kind === "multi_tier_routing" ? rawDowngradeDelta : 0n;

    for (const seg of winningPlan.segments) {
      promptCachingPicoUsd += seg.cachingSavingsPicoUsd;
      batchProcessingPicoUsd += seg.batchSavingsPicoUsd;
      deepseekOffPeakPicoUsd += seg.deepseekOffPeakSavingsPicoUsd;
    }
  }

  const strategyBreakdown: StrategySavingsBreakdown = {
    modelDowngradePicoUsd,
    multiTierRoutingPicoUsd,
    promptCachingPicoUsd,
    batchProcessingPicoUsd,
    deepseekOffPeakPicoUsd,
  };

  const monthlySavingsPicoUsd =
    baseline.monthlyTotalCostPicoUsd - winningPlan.finalTotalPicoUsd;
  const annualSavingsPicoUsd = monthlySavingsPicoUsd * 12n;

  // Build Applied and Rejected strategies transparently
  const appliedStrategies: AppliedOptimizationStrategy[] = [];
  const rejectedStrategies: RejectedOptimizationStrategy[] = [];

  const pushStrategy = (
    strategyId: OptimizationStrategyId,
    savingsPico: bigint,
    reason: string,
    assumptionsList: readonly string[],
    limitationsList: readonly string[],
  ) => {
    appliedStrategies.push({
      strategyId,
      label: PLAN_STRATEGY_LABELS[strategyId],
      applied: true,
      incrementalMonthlySavingsPicoUsd: savingsPico,
      incrementalAnnualSavingsPicoUsd: savingsPico * 12n,
      incrementalMonthlySavingsUsd: picoUsdToNumber(savingsPico),
      incrementalAnnualSavingsUsd: picoUsdToNumber(savingsPico * 12n),
      reason,
      assumptions: assumptionsList,
      limitations: limitationsList,
    });
  };

  if (modelDowngradePicoUsd > 0n) {
    pushStrategy(
      "model_downgrade",
      modelDowngradePicoUsd,
      winningPlan.downgradeReason ??
        `Switched 100% of traffic from ${currentModel.displayName} to ${winningPlan.targetModel.displayName}.`,
      [
        `Verified quality placement satisfies "${workload.qualityRequirement}" for ${workload.taskType}.`,
      ],
      [
        winningPlan.downgradeTradeOffs ?? "",
        winningPlan.downgradeLimitations ?? "",
        winningPlan.downgradeMigration ?? "",
      ].filter(Boolean),
    );
  } else {
    const retentionExplained =
      winningPlan.kind === "model_downgrade"
        ? `Switched to ${winningPlan.targetModel.displayName} (equal or higher list rate) solely to unlock net Batch/Caching savings ($0.00 attributed to list-price downgrade).`
        : winningPlan.kind === "retain_current" &&
            downgradeEval.eligibleCandidates.length > 0
          ? `Retained ${currentModel.displayName} because post-caching/batch optimization produces a lower total cost than switching to an eligible downgrade candidate.`
          : winningPlan.kind === "multi_tier_routing"
            ? "Superseded by multi-tier routing allocation plan (downgrade and routing do not stack)."
            : (downgradeEval.rejectedReasons[0] ??
              "No verified cheaper downgrade selected.");
    rejectedStrategies.push({
      strategyId: "model_downgrade",
      label: PLAN_STRATEGY_LABELS.model_downgrade,
      reason: retentionExplained,
    });
  }

  if (multiTierRoutingPicoUsd > 0n) {
    pushStrategy(
      "multi_tier_routing",
      multiTierRoutingPicoUsd,
      routingScenario.reason,
      routingScenario.assumptions,
      routingScenario.qualityRisks,
    );
  } else {
    const routeRejReason = routingScenario.eligible
      ? `Evaluated as a competing allocation plan ($${picoUsdToNumber(
          routingScenario.fullOptimizedCostPicoUsd,
        ).toFixed(
          2,
        )}/mo), but ${
          winningPlan.kind === "model_downgrade"
            ? `full downgrade to ${winningPlan.targetModel.displayName}`
            : `retaining ${currentModel.displayName}`
        } achieved lower or equal total cost without splitting traffic.`
      : routingScenario.reason;
    rejectedStrategies.push({
      strategyId: "multi_tier_routing",
      label: PLAN_STRATEGY_LABELS.multi_tier_routing,
      reason: routeRejReason,
    });
  }

  if (batchProcessingPicoUsd > 0n) {
    pushStrategy(
      "batch_processing",
      batchProcessingPicoUsd,
      `Applied verified Batch API rates on batch-eligible requests (${workload.batchEligiblePercent}%).`,
      winningPlan.segments.flatMap((s) => s.assumptions),
      winningPlan.segments.flatMap((s) => s.limitations),
    );
  } else {
    const firstBatchRej = winningPlan.segments.find(
      (s) => s.batchRejectedReason !== null,
    )?.batchRejectedReason;
    rejectedStrategies.push({
      strategyId: "batch_processing",
      label: PLAN_STRATEGY_LABELS.batch_processing,
      reason:
        firstBatchRej ??
        "Batch processing did not reduce cost on the winning plan.",
    });
  }

  if (deepseekOffPeakPicoUsd > 0n) {
    pushStrategy(
      "deepseek_off_peak",
      deepseekOffPeakPicoUsd,
      `Scheduled ${resolvedOptions.deepseekOffPeakSharePercent}% of batch-eligible traffic during DeepSeek off-peak UTC hours (50% discount).`,
      winningPlan.segments.flatMap((s) => s.assumptions),
      winningPlan.segments.flatMap((s) => s.limitations),
    );
  } else if (
    winningPlan.segments.some(
      (s) => s.segment.providerId === "deepseek",
    )
  ) {
    rejectedStrategies.push({
      strategyId: "deepseek_off_peak",
      label: PLAN_STRATEGY_LABELS.deepseek_off_peak,
      reason:
        workload.batchEligiblePercent <= 0
          ? "Workload reports 0% batch-eligible traffic available for off-peak UTC scheduling."
          : "DeepSeek off-peak scheduling produced zero savings under current options.",
    });
  }

  if (promptCachingPicoUsd > 0n) {
    pushStrategy(
      "prompt_caching",
      promptCachingPicoUsd,
      `Applied prompt caching across eligible repeated input prefixes (${workload.repeatedPrefixPercent}% repeated prefix, ${resolvedOptions.cacheHitRatePercent}% assumed warm hits).`,
      winningPlan.segments.flatMap((s) => s.assumptions),
      winningPlan.segments.flatMap((s) => s.limitations),
    );
  } else {
    const firstCacheRej = winningPlan.segments.find(
      (s) => s.cacheRejectedReason !== null,
    )?.cacheRejectedReason;
    rejectedStrategies.push({
      strategyId: "prompt_caching",
      label: PLAN_STRATEGY_LABELS.prompt_caching,
      reason:
        firstCacheRej ??
        "Prompt caching produced zero net savings after write/storage costs and stacking constraints.",
    });
  }

  // Always keep committed capacity strictly separate from primary plan
  const committedCapacityScenario = buildCommittedCapacityScenario({
    eligibleListPriceMonthlyPicoUsd: baseline.monthlyTotalCostPicoUsd,
    primaryOptimizedMonthlyPicoUsd: winningPlan.finalTotalPicoUsd,
  });

  const allAssumptions = Array.from(
    new Set([
      ...baseline.assumptions,
      ...winningPlan.segments.flatMap((s) => s.assumptions),
    ]),
  );
  const allLimitations = Array.from(
    new Set([
      ...winningPlan.segments.flatMap((s) => s.limitations),
      recommendation.evaluationDisclaimer,
    ]),
  );
  if (downgradeEval.provisionalSummaryNote) {
    allLimitations.unshift(downgradeEval.provisionalSummaryNote);
  }

  const verificationDates = Array.from(
    new Set([
      baseline.pricingVerifiedAt,
      ...winningPlan.segments.map((s) => s.segment.pricingVerifiedAt),
    ]),
  ).sort();

  const annualOptimizedCost = winningPlan.finalTotalPicoUsd * 12n;

  return {
    ok: true,
    data: {
      workloadId: baseline.workloadId,
      ...(baseline.workloadName !== undefined
        ? { workloadName: baseline.workloadName }
        : {}),
      taskType: workload.taskType,
      qualityRequirement: workload.qualityRequirement,
      originalProviderId: baseline.providerId,
      originalModelId: baseline.modelId,
      originalDisplayName: baseline.displayName,
      allocationPlan: winningPlan.kind,
      primaryTargetProviderId: winningPlan.targetModel.providerId,
      primaryTargetModelId: winningPlan.targetModel.modelId,
      primaryTargetDisplayName: winningPlan.targetModel.displayName,
      totalRequests,
      baselineMonthlyCostPicoUsd: baseline.monthlyTotalCostPicoUsd,
      baselineAnnualCostPicoUsd: baseline.annualTotalCostPicoUsd,
      optimizedMonthlyCostPicoUsd: winningPlan.finalTotalPicoUsd,
      optimizedAnnualCostPicoUsd: annualOptimizedCost,
      monthlySavingsPicoUsd,
      annualSavingsPicoUsd,
      baselineMonthlyCostUsd: baseline.monthlyTotalCostUsd,
      baselineAnnualCostUsd: baseline.annualTotalCostUsd,
      optimizedMonthlyCostUsd: picoUsdToNumber(winningPlan.finalTotalPicoUsd),
      optimizedAnnualCostUsd: picoUsdToNumber(annualOptimizedCost),
      monthlySavingsUsd: picoUsdToNumber(monthlySavingsPicoUsd),
      annualSavingsUsd: picoUsdToNumber(annualSavingsPicoUsd),
      savingsPercentage: computeSavingsPercentage(
        baseline.monthlyTotalCostPicoUsd,
        monthlySavingsPicoUsd,
      ),
      strategyBreakdown,
      appliedStrategies,
      rejectedStrategies,
      trafficSegments: winningPlan.segments.map((s) => s.segment),
      recommendationSummary: recommendation,
      provisionalAlternative: recommendation.bestProvisionalAlternative,
      provisionalAdditionalMonthlySavingsPicoUsd:
        recommendation.provisionalAdditionalMonthlySavingsPicoUsd,
      provisionalAdditionalAnnualSavingsPicoUsd:
        recommendation.provisionalAdditionalAnnualSavingsPicoUsd,
      provisionalAdditionalMonthlySavingsUsd:
        recommendation.provisionalAdditionalMonthlySavingsUsd,
      provisionalAdditionalAnnualSavingsUsd:
        recommendation.provisionalAdditionalAnnualSavingsUsd,
      routingScenario,
      committedCapacityScenario,
      pricingVerificationDates: verificationDates,
      assumptions: allAssumptions,
      limitations: allLimitations,
    },
  };
}

/**
 * Aggregates deterministic optimizations across multiple validated workloads
 * using exact BigInt picoUSD summation.
 */
export function optimizePortfolio(
  inputs: unknown,
  options?: OptimizationOptions,
): PortfolioOptimizationResponse {
  const optRes = validateAndResolveOptions(options);
  if (!optRes.ok) {
    return { ok: false, issues: optRes.issues };
  }
  const resolvedOptions = optRes.data;

  const parsedList = WorkloadListSchema.safeParse(inputs);
  if (!parsedList.success) {
    return {
      ok: false,
      issues: parsedList.error.issues.map((issue) => ({
        code: "INVALID_WORKLOAD_LIST",
        ...(issue.path.length > 0
          ? { field: issue.path.map(String).join(".") }
          : {}),
        message: issue.message,
      })),
    };
  }

  const workloadResults: WorkloadOptimizationResult[] = [];
  const allIssues: BaselineEngineIssue[] = [];

  for (const item of parsedList.data) {
    const res = optimizeWorkload(item, resolvedOptions);
    if (!res.ok) {
      allIssues.push(...res.issues);
    } else {
      workloadResults.push(res.data);
    }
  }

  if (allIssues.length > 0) {
    return { ok: false, issues: allIssues };
  }

  let baselineMonthlyCostPicoUsd = 0n;
  let optimizedMonthlyCostPicoUsd = 0n;
  let modelDowngradePicoUsd = 0n;
  let multiTierRoutingPicoUsd = 0n;
  let promptCachingPicoUsd = 0n;
  let batchProcessingPicoUsd = 0n;
  let deepseekOffPeakPicoUsd = 0n;
  let provisionalAdditionalMonthlySavingsPicoUsd = 0n;
  const dateSet = new Set<string>();

  for (const w of workloadResults) {
    baselineMonthlyCostPicoUsd += w.baselineMonthlyCostPicoUsd;
    optimizedMonthlyCostPicoUsd += w.optimizedMonthlyCostPicoUsd;
    modelDowngradePicoUsd += w.strategyBreakdown.modelDowngradePicoUsd;
    multiTierRoutingPicoUsd += w.strategyBreakdown.multiTierRoutingPicoUsd;
    promptCachingPicoUsd += w.strategyBreakdown.promptCachingPicoUsd;
    batchProcessingPicoUsd += w.strategyBreakdown.batchProcessingPicoUsd;
    deepseekOffPeakPicoUsd += w.strategyBreakdown.deepseekOffPeakPicoUsd;
    provisionalAdditionalMonthlySavingsPicoUsd +=
      w.provisionalAdditionalMonthlySavingsPicoUsd;
    for (const d of w.pricingVerificationDates) {
      dateSet.add(d);
    }
  }

  const baselineAnnualCostPicoUsd = baselineMonthlyCostPicoUsd * 12n;
  const optimizedAnnualCostPicoUsd = optimizedMonthlyCostPicoUsd * 12n;
  const monthlySavingsPicoUsd =
    baselineMonthlyCostPicoUsd - optimizedMonthlyCostPicoUsd;
  const annualSavingsPicoUsd = monthlySavingsPicoUsd * 12n;
  const provisionalAdditionalAnnualSavingsPicoUsd =
    provisionalAdditionalMonthlySavingsPicoUsd * 12n;

  const committedCapacityScenario = buildCommittedCapacityScenario({
    eligibleListPriceMonthlyPicoUsd: baselineMonthlyCostPicoUsd,
    primaryOptimizedMonthlyPicoUsd: optimizedMonthlyCostPicoUsd,
  });

  return {
    ok: true,
    data: {
      workloads: workloadResults,
      optionsApplied: resolvedOptions,
      baselineMonthlyCostPicoUsd,
      baselineAnnualCostPicoUsd,
      optimizedMonthlyCostPicoUsd,
      optimizedAnnualCostPicoUsd,
      monthlySavingsPicoUsd,
      annualSavingsPicoUsd,
      baselineMonthlyCostUsd: picoUsdToNumber(baselineMonthlyCostPicoUsd),
      baselineAnnualCostUsd: picoUsdToNumber(baselineAnnualCostPicoUsd),
      optimizedMonthlyCostUsd: picoUsdToNumber(optimizedMonthlyCostPicoUsd),
      optimizedAnnualCostUsd: picoUsdToNumber(optimizedAnnualCostPicoUsd),
      monthlySavingsUsd: picoUsdToNumber(monthlySavingsPicoUsd),
      annualSavingsUsd: picoUsdToNumber(annualSavingsPicoUsd),
      savingsPercentage: computeSavingsPercentage(
        baselineMonthlyCostPicoUsd,
        monthlySavingsPicoUsd,
      ),
      strategyBreakdown: {
        modelDowngradePicoUsd,
        multiTierRoutingPicoUsd,
        promptCachingPicoUsd,
        batchProcessingPicoUsd,
        deepseekOffPeakPicoUsd,
      },
      provisionalAdditionalMonthlySavingsPicoUsd,
      provisionalAdditionalAnnualSavingsPicoUsd,
      provisionalAdditionalMonthlySavingsUsd: picoUsdToNumber(
        provisionalAdditionalMonthlySavingsPicoUsd,
      ),
      provisionalAdditionalAnnualSavingsUsd: picoUsdToNumber(
        provisionalAdditionalAnnualSavingsPicoUsd,
      ),
      committedCapacityScenario,
      pricingVerificationDates: Array.from(dateSet).sort(),
      pipelineOrderDisclosure: PIPELINE_ORDER_DISCLOSURE,
    },
  };
}

// Re-export exact microUSD helper check if needed externally without unused warning
export { pricePer1MToMicroUsd };

// =========================================================================
// JSON-safe serialization
// =========================================================================

function serializeStrategyBreakdown(
  b: StrategySavingsBreakdown,
): SerializedStrategySavingsBreakdown {
  return {
    modelDowngradePicoUsd: b.modelDowngradePicoUsd.toString(),
    multiTierRoutingPicoUsd: b.multiTierRoutingPicoUsd.toString(),
    promptCachingPicoUsd: b.promptCachingPicoUsd.toString(),
    batchProcessingPicoUsd: b.batchProcessingPicoUsd.toString(),
    deepseekOffPeakPicoUsd: b.deepseekOffPeakPicoUsd.toString(),
    modelDowngradeUsdExact: picoUsdToDecimalString(b.modelDowngradePicoUsd),
    multiTierRoutingUsdExact: picoUsdToDecimalString(b.multiTierRoutingPicoUsd),
    promptCachingUsdExact: picoUsdToDecimalString(b.promptCachingPicoUsd),
    batchProcessingUsdExact: picoUsdToDecimalString(b.batchProcessingPicoUsd),
    deepseekOffPeakUsdExact: picoUsdToDecimalString(b.deepseekOffPeakPicoUsd),
  };
}

function serializeAppliedStrategy(
  s: AppliedOptimizationStrategy,
): SerializedAppliedOptimizationStrategy {
  return {
    strategyId: s.strategyId,
    label: s.label,
    applied: s.applied,
    incrementalMonthlySavingsPicoUsd:
      s.incrementalMonthlySavingsPicoUsd.toString(),
    incrementalAnnualSavingsPicoUsd:
      s.incrementalAnnualSavingsPicoUsd.toString(),
    incrementalMonthlySavingsUsdExact: picoUsdToDecimalString(
      s.incrementalMonthlySavingsPicoUsd,
    ),
    incrementalAnnualSavingsUsdExact: picoUsdToDecimalString(
      s.incrementalAnnualSavingsPicoUsd,
    ),
    incrementalMonthlySavingsUsd: s.incrementalMonthlySavingsUsd,
    incrementalAnnualSavingsUsd: s.incrementalAnnualSavingsUsd,
    reason: s.reason,
    assumptions: [...s.assumptions],
    limitations: [...s.limitations],
  };
}

function serializeTrafficSegment(
  seg: TrafficAllocationSegment,
): SerializedTrafficAllocationSegment {
  return {
    segmentLabel: seg.segmentLabel,
    segmentRole: seg.segmentRole,
    providerId: seg.providerId,
    modelId: seg.modelId,
    displayName: seg.displayName,
    requestCount: seg.requestCount.toString(),
    batchOrOffPeakRequests: seg.batchOrOffPeakRequests.toString(),
    realtimeRequests: seg.realtimeRequests.toString(),
    cacheAppliedToRealtime: seg.cacheAppliedToRealtime,
    cacheAppliedToBatchOrOffPeak: seg.cacheAppliedToBatchOrOffPeak,
    batchApplied: seg.batchApplied,
    deepseekOffPeakApplied: seg.deepseekOffPeakApplied,
    uncachedCostPicoUsd: seg.uncachedCostPicoUsd.toString(),
    costAfterBatchOrOffPeakPicoUsd:
      seg.costAfterBatchOrOffPeakPicoUsd.toString(),
    finalOptimizedCostPicoUsd: seg.finalOptimizedCostPicoUsd.toString(),
    pricingTierApplied: seg.pricingTierApplied,
    pricingVerifiedAt: seg.pricingVerifiedAt,
  };
}

function serializeRoutingScenario(
  r: RoutingScenarioComparison,
): SerializedRoutingScenarioComparison {
  return {
    eligible: r.eligible,
    evaluatedInPrimarySelection: r.evaluatedInPrimarySelection,
    selectedAsPrimaryPlan: r.selectedAsPrimaryPlan,
    targetProviderId: r.targetProviderId,
    targetModelId: r.targetModelId,
    targetDisplayName: r.targetDisplayName,
    easyRequestPercent: r.easyRequestPercent,
    easyRequests: r.easyRequests.toString(),
    remainingRequests: r.remainingRequests.toString(),
    uncachedCombinedCostPicoUsd: r.uncachedCombinedCostPicoUsd.toString(),
    fullOptimizedCostPicoUsd: r.fullOptimizedCostPicoUsd.toString(),
    savingsVsBaselineMonthlyPicoUsd:
      r.savingsVsBaselineMonthlyPicoUsd.toString(),
    savingsVsBaselineMonthlyUsdExact: picoUsdToDecimalString(
      r.savingsVsBaselineMonthlyPicoUsd,
    ),
    savingsVsBaselineMonthlyUsd: r.savingsVsBaselineMonthlyUsd,
    reason: r.reason,
    assumptions: [...r.assumptions],
    qualityRisks: [...r.qualityRisks],
    productionClassifierImplemented: r.productionClassifierImplemented,
  };
}

function serializeCommittedCapacity(
  c: WorkloadOptimizationResult["committedCapacityScenario"],
): SerializedCommittedCapacityScenario {
  return {
    strategyId: c.strategyId,
    scenarioLabel: c.scenarioLabel,
    isCommercialProviderOffer: c.isCommercialProviderOffer,
    stacksWithOtherDiscounts: c.stacksWithOtherDiscounts,
    discountRatePercent: c.discountRatePercent,
    eligibleListPriceMonthlyPicoUsd:
      c.eligibleListPriceMonthlyPicoUsd.toString(),
    monthlyDiscountPicoUsd: c.monthlyDiscountPicoUsd.toString(),
    annualDiscountPicoUsd: c.annualDiscountPicoUsd.toString(),
    monthlyCommittedCostPicoUsd: c.monthlyCommittedCostPicoUsd.toString(),
    annualCommittedCostPicoUsd: c.annualCommittedCostPicoUsd.toString(),
    monthlyDiscountUsdExact: picoUsdToDecimalString(c.monthlyDiscountPicoUsd),
    annualDiscountUsdExact: picoUsdToDecimalString(c.annualDiscountPicoUsd),
    monthlyCommittedCostUsdExact: picoUsdToDecimalString(
      c.monthlyCommittedCostPicoUsd,
    ),
    annualCommittedCostUsdExact: picoUsdToDecimalString(
      c.annualCommittedCostPicoUsd,
    ),
    monthlyDiscountUsd: c.monthlyDiscountUsd,
    annualDiscountUsd: c.annualDiscountUsd,
    monthlyCommittedCostUsd: c.monthlyCommittedCostUsd,
    annualCommittedCostUsd: c.annualCommittedCostUsd,
    beatsPrimaryOptimizedPlan: c.beatsPrimaryOptimizedPlan,
    additionalMonthlySavingsOverPrimaryPicoUsd:
      c.additionalMonthlySavingsOverPrimaryPicoUsd.toString(),
    additionalMonthlySavingsOverPrimaryUsd:
      c.additionalMonthlySavingsOverPrimaryUsd,
    eligibilityNotes: c.eligibilityNotes,
    assumptions: [...c.assumptions],
  };
}

export function serializeWorkloadOptimization(
  res: WorkloadOptimizationResult,
): SerializedWorkloadOptimizationResult {
  const serializedRec = serializeWorkloadRecommendation(
    res.recommendationSummary,
  );
  return {
    workloadId: res.workloadId,
    ...(res.workloadName !== undefined ? { workloadName: res.workloadName } : {}),
    taskType: res.taskType,
    qualityRequirement: res.qualityRequirement,
    originalProviderId: res.originalProviderId,
    originalModelId: res.originalModelId,
    originalDisplayName: res.originalDisplayName,
    allocationPlan: res.allocationPlan,
    primaryTargetProviderId: res.primaryTargetProviderId,
    primaryTargetModelId: res.primaryTargetModelId,
    primaryTargetDisplayName: res.primaryTargetDisplayName,
    totalRequests: res.totalRequests.toString(),
    baselineMonthlyCostPicoUsd: res.baselineMonthlyCostPicoUsd.toString(),
    baselineAnnualCostPicoUsd: res.baselineAnnualCostPicoUsd.toString(),
    optimizedMonthlyCostPicoUsd: res.optimizedMonthlyCostPicoUsd.toString(),
    optimizedAnnualCostPicoUsd: res.optimizedAnnualCostPicoUsd.toString(),
    monthlySavingsPicoUsd: res.monthlySavingsPicoUsd.toString(),
    annualSavingsPicoUsd: res.annualSavingsPicoUsd.toString(),
    baselineMonthlyCostUsdExact: picoUsdToDecimalString(
      res.baselineMonthlyCostPicoUsd,
    ),
    optimizedMonthlyCostUsdExact: picoUsdToDecimalString(
      res.optimizedMonthlyCostPicoUsd,
    ),
    monthlySavingsUsdExact: picoUsdToDecimalString(res.monthlySavingsPicoUsd),
    annualSavingsUsdExact: picoUsdToDecimalString(res.annualSavingsPicoUsd),
    baselineMonthlyCostUsd: res.baselineMonthlyCostUsd,
    baselineAnnualCostUsd: res.baselineAnnualCostUsd,
    optimizedMonthlyCostUsd: res.optimizedMonthlyCostUsd,
    optimizedAnnualCostUsd: res.optimizedAnnualCostUsd,
    monthlySavingsUsd: res.monthlySavingsUsd,
    annualSavingsUsd: res.annualSavingsUsd,
    savingsPercentage: res.savingsPercentage,
    strategyBreakdown: serializeStrategyBreakdown(res.strategyBreakdown),
    appliedStrategies: res.appliedStrategies.map(serializeAppliedStrategy),
    rejectedStrategies: [...res.rejectedStrategies],
    trafficSegments: res.trafficSegments.map(serializeTrafficSegment),
    provisionalAlternative: serializedRec.bestProvisionalAlternative,
    provisionalAdditionalMonthlySavingsPicoUsd:
      res.provisionalAdditionalMonthlySavingsPicoUsd.toString(),
    provisionalAdditionalAnnualSavingsPicoUsd:
      res.provisionalAdditionalAnnualSavingsPicoUsd.toString(),
    provisionalAdditionalMonthlySavingsUsd:
      res.provisionalAdditionalMonthlySavingsUsd,
    provisionalAdditionalAnnualSavingsUsd:
      res.provisionalAdditionalAnnualSavingsUsd,
    routingScenario: serializeRoutingScenario(res.routingScenario),
    committedCapacityScenario: serializeCommittedCapacity(
      res.committedCapacityScenario,
    ),
    pricingVerificationDates: [...res.pricingVerificationDates],
    assumptions: [...res.assumptions],
    limitations: [...res.limitations],
  };
}

export function serializePortfolioOptimization(
  res: PortfolioOptimizationResult,
): SerializedPortfolioOptimizationResult {
  return {
    workloads: res.workloads.map(serializeWorkloadOptimization),
    optionsApplied: res.optionsApplied,
    baselineMonthlyCostPicoUsd: res.baselineMonthlyCostPicoUsd.toString(),
    baselineAnnualCostPicoUsd: res.baselineAnnualCostPicoUsd.toString(),
    optimizedMonthlyCostPicoUsd: res.optimizedMonthlyCostPicoUsd.toString(),
    optimizedAnnualCostPicoUsd: res.optimizedAnnualCostPicoUsd.toString(),
    monthlySavingsPicoUsd: res.monthlySavingsPicoUsd.toString(),
    annualSavingsPicoUsd: res.annualSavingsPicoUsd.toString(),
    baselineMonthlyCostUsdExact: picoUsdToDecimalString(
      res.baselineMonthlyCostPicoUsd,
    ),
    optimizedMonthlyCostUsdExact: picoUsdToDecimalString(
      res.optimizedMonthlyCostPicoUsd,
    ),
    monthlySavingsUsdExact: picoUsdToDecimalString(res.monthlySavingsPicoUsd),
    annualSavingsUsdExact: picoUsdToDecimalString(res.annualSavingsPicoUsd),
    baselineMonthlyCostUsd: res.baselineMonthlyCostUsd,
    baselineAnnualCostUsd: res.baselineAnnualCostUsd,
    optimizedMonthlyCostUsd: res.optimizedMonthlyCostUsd,
    optimizedAnnualCostUsd: res.optimizedAnnualCostUsd,
    monthlySavingsUsd: res.monthlySavingsUsd,
    annualSavingsUsd: res.annualSavingsUsd,
    savingsPercentage: res.savingsPercentage,
    strategyBreakdown: serializeStrategyBreakdown(res.strategyBreakdown),
    provisionalAdditionalMonthlySavingsPicoUsd:
      res.provisionalAdditionalMonthlySavingsPicoUsd.toString(),
    provisionalAdditionalAnnualSavingsPicoUsd:
      res.provisionalAdditionalAnnualSavingsPicoUsd.toString(),
    provisionalAdditionalMonthlySavingsUsd:
      res.provisionalAdditionalMonthlySavingsUsd,
    provisionalAdditionalAnnualSavingsUsd:
      res.provisionalAdditionalAnnualSavingsUsd,
    committedCapacityScenario: serializeCommittedCapacity(
      res.committedCapacityScenario,
    ),
    pricingVerificationDates: [...res.pricingVerificationDates],
    pipelineOrderDisclosure: res.pipelineOrderDisclosure,
  };
}
