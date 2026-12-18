import { resolveModelLimitsAndRates } from "@/lib/engine/limits";
import {
  calculateTokenCostPicoUsd,
  pricePer1MToMicroUsd,
} from "@/lib/engine/precision";
import type { ResolvedOptimizationOptions } from "@/types/optimization";
import type { ModelPricingEntry } from "@/types/pricing";
import type { Workload } from "@/types/workload";
import { splitBigIntByPercent } from "./caching";

export interface BatchAndOffPeakRates {
  readonly batchSupported: boolean;
  readonly batchInputPer1M: number | null;
  readonly batchOutputPer1M: number | null;
  readonly batchRejectionReason: string | null;
  readonly deepseekOffPeakSupported: boolean;
  readonly offPeakInputPer1M: number | null;
  readonly offPeakOutputPer1M: number | null;
  readonly offPeakCacheReadPer1M: number | null;
}

/**
 * Resolves verified Batch API vs. DeepSeek off-peak UTC rates for a segment,
 * preserving whole-request long-context threshold scaling where applicable.
 */
export function resolveBatchAndOffPeakRates(
  workload: Workload,
  model: ModelPricingEntry,
):
  | { readonly ok: true; readonly data: BatchAndOffPeakRates }
  | { readonly ok: false; readonly reason: string } {
  const limitRes = resolveModelLimitsAndRates(
    {
      ...workload,
      providerId: model.providerId,
      modelId: model.modelId,
    },
    model,
  );
  if (!limitRes.ok) {
    return {
      ok: false,
      reason: limitRes.issues.map((i) => i.message).join(" "),
    };
  }

  let batchInputPer1M: number | null = null;
  let batchOutputPer1M: number | null = null;
  let batchSupported = false;
  let batchRejectionReason: string | null = null;

  if (
    model.batchSupport === "supported" &&
    model.batchInputPer1M !== null &&
    model.batchOutputPer1M !== null
  ) {
    batchSupported = true;
    // Scale verified batch discount ratio against active standard or long-context rate.
    const inMicro =
      (pricePer1MToMicroUsd(model.batchInputPer1M) *
        pricePer1MToMicroUsd(limitRes.effectiveInputPricePer1M)) /
      pricePer1MToMicroUsd(model.inputPer1M);
    const outMicro =
      (pricePer1MToMicroUsd(model.batchOutputPer1M) *
        pricePer1MToMicroUsd(limitRes.effectiveOutputPricePer1M)) /
      pricePer1MToMicroUsd(model.outputPer1M);
    batchInputPer1M = Number(inMicro) / 1_000_000;
    batchOutputPer1M = Number(outMicro) / 1_000_000;
  } else if (model.providerId === "deepseek") {
    batchRejectionReason =
      "DeepSeek does not provide a dedicated Batch API endpoint (async savings require off-peak UTC scheduling instead).";
  } else {
    batchRejectionReason = `${model.displayName} Batch API support is "${model.batchSupport}" (${model.batchNotes}).`;
  }

  let deepseekOffPeakSupported = false;
  let offPeakInputPer1M: number | null = null;
  let offPeakOutputPer1M: number | null = null;
  let offPeakCacheReadPer1M: number | null = null;

  if (model.providerId === "deepseek") {
    const timeCond = model.pricingConditions.find(
      (c) =>
        c.kind === "time_window" &&
        c.altInputPer1M !== undefined &&
        c.altOutputPer1M !== undefined,
    );
    if (timeCond) {
      deepseekOffPeakSupported = true;
      offPeakInputPer1M = timeCond.altInputPer1M ?? null;
      offPeakOutputPer1M = timeCond.altOutputPer1M ?? null;
      offPeakCacheReadPer1M = timeCond.altCachedInputReadPer1M ?? null;
    }
  }

  return {
    ok: true,
    data: {
      batchSupported,
      batchInputPer1M,
      batchOutputPer1M,
      batchRejectionReason,
      deepseekOffPeakSupported,
      offPeakInputPer1M,
      offPeakOutputPer1M,
      offPeakCacheReadPer1M,
    },
  };
}

export function computeSegmentStandardCostPicoUsd(
  workload: Workload,
  requests: bigint,
  inputPer1M: number,
  outputPer1M: number,
): bigint {
  if (requests === 0n) {
    return 0n;
  }
  const inputTokens = requests * BigInt(workload.avgInputTokens);
  const outputTokens = requests * BigInt(workload.avgOutputTokens);
  return (
    calculateTokenCostPicoUsd(inputTokens, inputPer1M) +
    calculateTokenCostPicoUsd(outputTokens, outputPer1M)
  );
}

/**
 * Splits a segment into mutually exclusive async-eligible and realtime requests.
 * For DeepSeek, applies the conservative off-peak schedulable share rather than
 * assuming 100% of batchable traffic runs during off-peak UTC hours.
 */
export function partitionSegmentByAsyncEligibility(
  totalRequests: bigint,
  workload: Workload,
  model: ModelPricingEntry,
  options: ResolvedOptimizationOptions,
): {
  readonly asyncCandidateRequests: bigint;
  readonly realtimeRequests: bigint;
  readonly rawBatchEligibleRequests: bigint;
  readonly mode: "batch_api" | "deepseek_off_peak" | "none";
} {
  if (totalRequests === 0n || workload.batchEligiblePercent <= 0) {
    return {
      asyncCandidateRequests: 0n,
      realtimeRequests: totalRequests,
      rawBatchEligibleRequests: 0n,
      mode: "none",
    };
  }

  const rawBatchEligibleRequests = splitBigIntByPercent(
    totalRequests,
    workload.batchEligiblePercent,
  ).part;

  if (model.providerId === "deepseek") {
    const offPeakRequests = splitBigIntByPercent(
      rawBatchEligibleRequests,
      options.deepseekOffPeakSharePercent,
    ).part;
    return {
      asyncCandidateRequests: offPeakRequests,
      realtimeRequests: totalRequests - offPeakRequests,
      rawBatchEligibleRequests,
      mode: offPeakRequests > 0n ? "deepseek_off_peak" : "none",
    };
  }

  if (model.batchSupport === "supported") {
    return {
      asyncCandidateRequests: rawBatchEligibleRequests,
      realtimeRequests: totalRequests - rawBatchEligibleRequests,
      rawBatchEligibleRequests,
      mode: rawBatchEligibleRequests > 0n ? "batch_api" : "none",
    };
  }

  return {
    asyncCandidateRequests: 0n,
    realtimeRequests: totalRequests,
    rawBatchEligibleRequests,
    mode: "none",
  };
}
