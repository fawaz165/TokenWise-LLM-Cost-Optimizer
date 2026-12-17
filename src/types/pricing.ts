/**
 * Domain types for TokenWise's verified LLM pricing catalog.
 *
 * Kept strictly declarative (no cost-calculation formulas in Day 1 Milestone 2).
 * Missing, unsupported, or unverified prices are represented as `null` paired
 * with explicit support status fields rather than `0`.
 */

export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "mistral"
  | "deepseek"
  | "groq";

export type FeatureSupportStatus = "supported" | "unsupported" | "unverified";

export type ModelPricingTier = "flagship" | "mid" | "economy";

export interface PricingProvider {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly category: "proprietary" | "hosted-open-weight";
  readonly officialPricingUrl: string;
  readonly verifiedAt: string;
  readonly notes: string;
}

export interface CacheWritePricing {
  /** Write price per 1M tokens for the default/short TTL, or null if free/not billed. */
  readonly shortTtlPer1M: number | null;
  readonly shortTtlLabel: string;
  /** Write price per 1M tokens for an extended TTL option, when offered. */
  readonly longTtlPer1M: number | null;
  readonly longTtlLabel: string | null;
  /** Hourly cache storage price per 1M tokens/hour, when billed separately. */
  readonly storagePer1MPerHour: number | null;
}

export interface PricingCondition {
  readonly kind:
    | "context_threshold"
    | "time_window"
    | "service_tier"
    | "regional_surcharge"
    | "upcoming_change"
    | "promotional_list_variance";
  readonly summary: string;
  /** Optional threshold in input tokens where pricing steps up (e.g., 100_000 or 272_000). */
  readonly thresholdTokens?: number;
  readonly altInputPer1M?: number;
  readonly altOutputPer1M?: number;
  readonly altCachedInputReadPer1M?: number;
}

export interface ModelPricingEntry {
  readonly providerId: ProviderId;
  readonly modelId: string;
  readonly displayName: string;
  readonly pricingTier: ModelPricingTier;
  readonly releaseStatus: "ga" | "preview";
  readonly calculationReady: boolean;
  readonly currency: "USD";

  /** Base synchronous input price in USD per 1M tokens. */
  readonly inputPer1M: number;
  /** Base synchronous output price in USD per 1M tokens. */
  readonly outputPer1M: number;

  /** Prompt/context caching metadata and rates (null when unsupported or unverified). */
  readonly cacheSupport: FeatureSupportStatus;
  readonly cachedInputReadPer1M: number | null;
  readonly cacheWrite: CacheWritePricing | null;
  readonly minCacheableTokens: number | null;
  readonly cacheEligibilityNotes: string;

  /** Asynchronous batch processing metadata and rates (null when unsupported or unverified). */
  readonly batchSupport: FeatureSupportStatus;
  readonly batchInputPer1M: number | null;
  readonly batchOutputPer1M: number | null;
  readonly batchStacksWithCache: boolean | null;
  readonly batchNotes: string;

  /** Context and output limits. */
  readonly contextWindowTokens: number;
  readonly maxOutputTokens: number | null;

  /** Conditional pricing rules (cliffs, peak/off-peak windows, regional fees). */
  readonly pricingConditions: readonly PricingCondition[];

  /** Primary official source and actual verification date (YYYY-MM-DD). */
  readonly sourceUrl: string;
  readonly verifiedAt: string;
}
