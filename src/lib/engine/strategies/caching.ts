import { resolveModelLimitsAndRates } from "@/lib/engine/limits";
import {
  calculateTokenCostPicoUsd,
  pricePer1MToMicroUsd,
} from "@/lib/engine/precision";
import type { PricingTierApplied } from "@/types/engine";
import type { ResolvedOptimizationOptions } from "@/types/optimization";
import type { ModelPricingEntry } from "@/types/pricing";
import type { Workload } from "@/types/workload";

export interface SegmentCachingEvaluation {
  readonly eligible: boolean;
  readonly rejectionReason: string | null;
  readonly cacheablePrefixTokensPerRequest: bigint;
  readonly cacheFloorTokens: bigint;
  readonly cacheBlockSizeTokens: bigint;
  readonly hitRequests: bigint;
  readonly missRequests: bigint;
  readonly storageCostPicoUsd: bigint;
  readonly uncachedInputAndOutputCostPicoUsd: bigint;
  readonly cachedTotalCostPicoUsd: bigint;
  readonly monthlySavingsPicoUsd: bigint;
  readonly pricingTierApplied: PricingTierApplied;
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
}

export function splitBigIntByPercent(
  total: bigint,
  percent: number,
): { readonly part: bigint; readonly remainder: bigint } {
  if (total <= 0n || percent <= 0) {
    return { part: 0n, remainder: total };
  }
  if (percent >= 100) {
    return { part: total, remainder: 0n };
  }
  const scaled = BigInt(Math.round(percent * 10_000));
  const part = (total * scaled) / 1_000_000n;
  return { part, remainder: total - part };
}

function getCacheBlockSizeTokens(model: ModelPricingEntry): bigint {
  // Mistral prompt caching uses verified 64-token blocks.
  if (model.providerId === "mistral") {
    return 64n;
  }
  return 1n;
}

function getConservativeFloorAssumption(model: ModelPricingEntry): {
  readonly floorTokens: bigint;
  readonly isFloorAssumed: boolean;
} {
  if (model.minCacheableTokens !== null) {
    return {
      floorTokens: BigInt(model.minCacheableTokens),
      isFloorAssumed: false,
    };
  }
  // Explicit Google 3.5 Flash-Lite vs automatic KV block engines (DeepSeek/Groq).
  if (model.providerId === "google") {
    return { floorTokens: 1024n, isFloorAssumed: true };
  }
  return { floorTokens: 64n, isFloorAssumed: true };
}

function resolveVerifiedWriteSurchargePolicy(
  model: ModelPricingEntry,
  options: ResolvedOptimizationOptions,
  activeInputPricePer1M: number,
):
  | {
      readonly verified: true;
      readonly writePer1M: number;
      readonly writeNotes: string;
    }
  | {
      readonly verified: false;
      readonly reason: string;
    } {
  const cw = model.cacheWrite;
  if (cw) {
    if (cw.shortTtlPer1M !== null) {
      const baseShort = cw.shortTtlPer1M;
      const baseLong = cw.longTtlPer1M ?? cw.shortTtlPer1M;
      const selectedBaseWrite =
        options.cacheTtlTier === "long_ttl" ? baseLong : baseShort;

      // Preserve long-context scaling ratio when > threshold applies (e.g. >272K OpenAI or >100K Haiku 5.5).
      const activeWriteMicro =
        (pricePer1MToMicroUsd(selectedBaseWrite) *
          pricePer1MToMicroUsd(activeInputPricePer1M)) /
        pricePer1MToMicroUsd(model.inputPer1M);

      const writePer1M = Number(activeWriteMicro) / 1_000_000;
      const label =
        options.cacheTtlTier === "long_ttl" && cw.longTtlLabel
          ? cw.longTtlLabel
          : (cw.shortTtlLabel ?? "Paid cache write");

      return {
        verified: true,
        writePer1M,
        writeNotes: `Cache misses bill explicit cache writes via ${label} ($${writePer1M}/1M tokens).`,
      };
    }

    // Verified pre-2027-01-12 Gemini 4 implicit caching or explicit storage-billed cache.
    if (
      model.providerId === "google" &&
      (model.modelId.startsWith("gemini-4-") || cw.storagePer1MPerHour !== null)
    ) {
      return {
        verified: true,
        writePer1M: activeInputPricePer1M,
        writeNotes: model.modelId.startsWith("gemini-4-")
          ? "Gemini 4 uses implicit caching with standard input rates on misses prior to the scheduled 2027-01-12 1.25x write change (not applied as of 2026-12-18)."
          : `Explicit cache creation bills standard input ($${activeInputPricePer1M}/1M) plus $${cw.storagePer1MPerHour}/1M/hr storage.`,
      };
    }
  }

  // Automatic prompt/disk caching confirmed with no write surcharge in verified notes.
  const notesLower = model.cacheEligibilityNotes.toLowerCase();
  if (
    cw === null &&
    (notesLower.includes("automatic") || notesLower.includes("no write surcharge"))
  ) {
    return {
      verified: true,
      writePer1M: activeInputPricePer1M,
      writeNotes:
        "Automatic context caching bills standard input rate on cache misses with no separate write multiplier.",
    };
  }

  return {
    verified: false,
    reason:
      "Cache-write pricing is not verified in official provider docs; refusing to assume free cache writes.",
  };
}

export interface CachingRateOverride {
  readonly mode: "standard" | "batch_stacked" | "deepseek_off_peak";
  readonly inputPer1M: number;
  readonly outputPer1M: number;
  readonly cacheReadPer1M: number;
  readonly includeStorageCost: boolean;
}

/**
 * Computes exact prompt caching cost and savings for a single homogeneous request slice.
 * Repeated prefix % is strictly separated from warm cache-hit rate %.
 */
export function evaluateSegmentPromptCaching(params: {
  readonly workload: Workload;
  readonly model: ModelPricingEntry;
  readonly segmentRequests: bigint;
  readonly options: ResolvedOptimizationOptions;
  readonly overrideRates?: CachingRateOverride;
}): SegmentCachingEvaluation {
  const { workload, model, segmentRequests, options, overrideRates } = params;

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
      eligible: false,
      rejectionReason: limitRes.issues.map((i) => i.message).join(" "),
      cacheablePrefixTokensPerRequest: 0n,
      cacheFloorTokens: 0n,
      cacheBlockSizeTokens: 1n,
      hitRequests: 0n,
      missRequests: segmentRequests,
      storageCostPicoUsd: 0n,
      uncachedInputAndOutputCostPicoUsd: 0n,
      cachedTotalCostPicoUsd: 0n,
      monthlySavingsPicoUsd: 0n,
      pricingTierApplied: "standard",
      assumptions: [],
      limitations: [],
    };
  }

  const stdInputPer1M =
    overrideRates?.inputPer1M ?? limitRes.effectiveInputPricePer1M;
  const stdOutputPer1M =
    overrideRates?.outputPer1M ?? limitRes.effectiveOutputPricePer1M;

  const totalInputTokens = segmentRequests * BigInt(workload.avgInputTokens);
  const totalOutputTokens = segmentRequests * BigInt(workload.avgOutputTokens);
  const uncachedCostPicoUsd =
    calculateTokenCostPicoUsd(totalInputTokens, stdInputPer1M) +
    calculateTokenCostPicoUsd(totalOutputTokens, stdOutputPer1M);

  const reject = (reason: string): SegmentCachingEvaluation => ({
    eligible: false,
    rejectionReason: reason,
    cacheablePrefixTokensPerRequest: 0n,
    cacheFloorTokens: 0n,
    cacheBlockSizeTokens: getCacheBlockSizeTokens(model),
    hitRequests: 0n,
    missRequests: segmentRequests,
    storageCostPicoUsd: 0n,
    uncachedInputAndOutputCostPicoUsd: uncachedCostPicoUsd,
    cachedTotalCostPicoUsd: uncachedCostPicoUsd,
    monthlySavingsPicoUsd: 0n,
    pricingTierApplied: limitRes.pricingTierApplied,
    assumptions: [],
    limitations: [],
  });

  if (segmentRequests === 0n) {
    return reject("Segment has 0 requests allocated.");
  }

  if (model.cacheSupport !== "supported" || model.cachedInputReadPer1M === null) {
    return reject(
      `${model.displayName} prompt caching is marked "${model.cacheSupport}" in the verified catalog (${model.cacheEligibilityNotes}).`,
    );
  }

  if (workload.repeatedPrefixPercent <= 0) {
    return reject(
      "Workload reports 0% repeated input prefix, so no tokens qualify for prompt caching.",
    );
  }

  if (options.cacheHitRatePercent <= 0) {
    return reject(
      "Configured cache-hit rate is 0%, so all requests incur cold-start pricing.",
    );
  }

  const { floorTokens, isFloorAssumed } = getConservativeFloorAssumption(model);
  const rawPrefixTokens = splitBigIntByPercent(
    BigInt(workload.avgInputTokens),
    workload.repeatedPrefixPercent,
  ).part;

  if (rawPrefixTokens < floorTokens) {
    return reject(
      `Repeated input prefix (${rawPrefixTokens.toLocaleString(
        "en-US",
      )} tokens) is below ${model.displayName}'s minimum cacheable floor (${floorTokens.toLocaleString(
        "en-US",
      )} tokens).`,
    );
  }

  const blockSize = getCacheBlockSizeTokens(model);
  const cacheablePrefix = (rawPrefixTokens / blockSize) * blockSize;
  if (cacheablePrefix < floorTokens || cacheablePrefix === 0n) {
    return reject(
      `Quantized cacheable prefix (${cacheablePrefix.toLocaleString(
        "en-US",
      )} tokens in ${blockSize.toString()}-token blocks) is below the cache threshold.`,
    );
  }

  const writePolicy = resolveVerifiedWriteSurchargePolicy(
    model,
    options,
    limitRes.effectiveInputPricePer1M,
  );
  if (!writePolicy.verified) {
    return reject(writePolicy.reason);
  }

  // Resolve long-context cache read rate if > 272K / > 100K applies.
  let activeCacheReadPer1M = model.cachedInputReadPer1M;
  if (limitRes.pricingTierApplied === "long_context") {
    const cond = model.pricingConditions.find(
      (c) =>
        c.kind === "context_threshold" &&
        c.altCachedInputReadPer1M !== undefined,
    );
    if (cond?.altCachedInputReadPer1M !== undefined) {
      activeCacheReadPer1M = cond.altCachedInputReadPer1M;
    }
  }

  let effectiveCacheReadPer1M = overrideRates
    ? overrideRates.cacheReadPer1M
    : activeCacheReadPer1M;
  let effectiveWritePer1M = writePolicy.writePer1M;

  if (overrideRates?.mode === "batch_stacked" && model.batchInputPer1M !== null) {
    // Verified batch stacking applies batch input ratio (e.g. 50%) to cache read & write rates.
    const batchRatioMicro =
      (pricePer1MToMicroUsd(model.batchInputPer1M) * 1_000_000n) /
      pricePer1MToMicroUsd(model.inputPer1M);
    const cacheReadMicro =
      (pricePer1MToMicroUsd(activeCacheReadPer1M) * batchRatioMicro) /
      1_000_000n;
    const writeMicro =
      (pricePer1MToMicroUsd(writePolicy.writePer1M) * batchRatioMicro) /
      1_000_000n;
    effectiveCacheReadPer1M = Number(cacheReadMicro) / 1_000_000;
    effectiveWritePer1M = Number(writeMicro) / 1_000_000;
  } else if (overrideRates?.mode === "deepseek_off_peak") {
    const timeCond = model.pricingConditions.find(
      (c) => c.kind === "time_window" && c.altCachedInputReadPer1M !== undefined,
    );
    if (timeCond?.altCachedInputReadPer1M !== undefined) {
      effectiveCacheReadPer1M = timeCond.altCachedInputReadPer1M;
    }
    effectiveWritePer1M = stdInputPer1M;
  }

  const { part: hitRequests, remainder: missRequests } = splitBigIntByPercent(
    segmentRequests,
    options.cacheHitRatePercent,
  );

  const dynamicInputPerRequest =
    BigInt(workload.avgInputTokens) - cacheablePrefix;
  const hitCachedTokens = hitRequests * cacheablePrefix;
  const missWriteTokens = missRequests * cacheablePrefix;
  const dynamicInputTokens = segmentRequests * dynamicInputPerRequest;

  const cacheHitCostPicoUsd = calculateTokenCostPicoUsd(
    hitCachedTokens,
    effectiveCacheReadPer1M,
  );
  const cacheMissWriteCostPicoUsd = calculateTokenCostPicoUsd(
    missWriteTokens,
    effectiveWritePer1M,
  );
  const dynamicInputCostPicoUsd = calculateTokenCostPicoUsd(
    dynamicInputTokens,
    stdInputPer1M,
  );
  const outputCostPicoUsd = calculateTokenCostPicoUsd(
    totalOutputTokens,
    stdOutputPer1M,
  );

  let storageCostPicoUsd = 0n;
  const storagePer1MPerHour = model.cacheWrite?.storagePer1MPerHour ?? null;
  if (
    storagePer1MPerHour !== null &&
    (overrideRates?.includeStorageCost ?? true)
  ) {
    storageCostPicoUsd = calculateTokenCostPicoUsd(
      cacheablePrefix * BigInt(options.cacheStorageHoursPerMonth),
      storagePer1MPerHour,
    );
  }

  const cachedTotalCostPicoUsd =
    cacheHitCostPicoUsd +
    cacheMissWriteCostPicoUsd +
    dynamicInputCostPicoUsd +
    outputCostPicoUsd +
    storageCostPicoUsd;

  if (cachedTotalCostPicoUsd >= uncachedCostPicoUsd) {
    return {
      ...reject(
        `Net caching cost exceeds uncached baseline at ${options.cacheHitRatePercent}% cache hit rate${
          storageCostPicoUsd > 0n
            ? ` (including $${model.cacheWrite?.storagePer1MPerHour}/1M/hr storage over ${options.cacheStorageHoursPerMonth}h)`
            : ""
        }; caching skipped to prevent negative savings.`,
      ),
      cacheablePrefixTokensPerRequest: cacheablePrefix,
      cacheFloorTokens: floorTokens,
      cacheBlockSizeTokens: blockSize,
      hitRequests,
      missRequests,
      storageCostPicoUsd,
      cachedTotalCostPicoUsd,
    };
  }

  const assumptions: string[] = [
    `Repeated prefix (${workload.repeatedPrefixPercent}% -> ${cacheablePrefix.toLocaleString(
      "en-US",
    )} cacheable tokens/req after >=${floorTokens.toLocaleString(
      "en-US",
    )} floor and ${blockSize.toString()}-token blocks) is distinct from warm cache hit rate (${options.cacheHitRatePercent}% hits / ${100 - options.cacheHitRatePercent}% misses).`,
    writePolicy.writeNotes,
  ];
  if (isFloorAssumed) {
    assumptions.push(
      `Minimum cacheable prefix (${floorTokens.toLocaleString(
        "en-US",
      )} tokens) is a conservative assumption because ${model.displayName}'s exact prefix floor is unverified in official docs.`,
    );
  }
  if (storageCostPicoUsd > 0n) {
    assumptions.push(
      `Includes explicit cache storage charge ($${storagePer1MPerHour}/1M/hr x ${options.cacheStorageHoursPerMonth}h/mo) billed once for the stored prefix.`,
    );
  }

  const limitations: string[] = [];
  if (model.providerId === "google" && model.modelId.startsWith("gemini-4-")) {
    limitations.push(
      "Gemini 4 multi-turn conversations recompute a trailing 2,050-token window when turns add fewer than 2,050 tokens, and scheduled 1.25x cache write billing begins 2027-01-12.",
    );
  }
  if (model.providerId === "groq") {
    limitations.push(
      "Groq prompt cache expires after ~2 hours of inactivity and does not stack with Batch API discounts.",
    );
  }

  return {
    eligible: true,
    rejectionReason: null,
    cacheablePrefixTokensPerRequest: cacheablePrefix,
    cacheFloorTokens: floorTokens,
    cacheBlockSizeTokens: blockSize,
    hitRequests,
    missRequests,
    storageCostPicoUsd,
    uncachedInputAndOutputCostPicoUsd: uncachedCostPicoUsd,
    cachedTotalCostPicoUsd,
    monthlySavingsPicoUsd: uncachedCostPicoUsd - cachedTotalCostPicoUsd,
    pricingTierApplied: limitRes.pricingTierApplied,
    assumptions,
    limitations,
  };
}
