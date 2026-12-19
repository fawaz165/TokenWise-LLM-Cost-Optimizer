import { IntakeError } from "@/lib/ai/errors";
import { PICO_USD_PER_USD } from "@/lib/engine/precision";
import type { IntakeUsageMetadata } from "@/types/intake";

/**
 * Hard application-wide spending ceiling in exact integer pico-USD (10^-12 USD).
 * $5.00 = 5,000,000,000,000 pico-USD.
 */
export const HARD_DAILY_BUDGET_CAP_PICO_USD = 5n * PICO_USD_PER_USD;

/**
 * Verified model pricing table for server-side budget enforcement.
 * Rejects any unsupported `GEMINI_MODEL` override so budget math always matches
 * the actual configured model's rate card.
 */
export const GEMINI_35_FLASH_LITE_PRICING: ModelTokenPricingMicroUsd = {
  inputPer1MMicroUsd: 300_000n,
  outputPer1MMicroUsd: 2_500_000n,
};

export const VERIFIED_INTAKE_MODEL_PRICING: Readonly<
  Record<string, ModelTokenPricingMicroUsd>
> = {
  "gemini-3.5-flash-lite": GEMINI_35_FLASH_LITE_PRICING,
};

/**
 * Additional safety margin added to exact `countTokens` output to cover
 * structured `responseJsonSchema` framing overhead until verified live against
 * Gemini billing invoices.
 */
export const COUNT_TOKENS_SCHEMA_SAFETY_MARGIN = 512;

export function getVerifiedIntakeModelPricing(
  modelId: string,
): ModelTokenPricingMicroUsd {
  const pricing = VERIFIED_INTAKE_MODEL_PRICING[modelId];
  if (!pricing) {
    throw new IntakeError(
      "INVALID_CONFIG",
      `Unsupported intake model "${modelId}". Only verified models with confirmed billing rates are permitted.`,
      503,
    );
  }
  return pricing;
}

export interface ModelTokenPricingMicroUsd {
  readonly inputPer1MMicroUsd: bigint;
  readonly outputPer1MMicroUsd: bigint;
}

/**
 * Converts a USD budget (<= $5.00) strictly to integer pico-USD without floats.
 * Rounds down safely so rounding can never exceed the hard $5 ceiling.
 */
export function budgetUsdToPicoUsd(budgetUsd: number): bigint {
  if (!Number.isFinite(budgetUsd) || budgetUsd <= 0 || budgetUsd > 5) {
    throw new Error("Daily budget must be greater than $0 and at most $5.");
  }
  const microUsd = BigInt(Math.floor(budgetUsd * 1_000_000));
  const picoUsd = microUsd * 1_000_000n;
  return picoUsd > HARD_DAILY_BUDGET_CAP_PICO_USD
    ? HARD_DAILY_BUDGET_CAP_PICO_USD
    : picoUsd;
}

/**
 * Conservative upper-bound input token estimate used ONLY when exact
 * `countTokens` measurement is unavailable. Assumes worst-case 1 token/char
 * on user text plus a generous 4,000-token margin for system instructions,
 * 21-model allowlist, responseJsonSchema, and provider framing overhead.
 */
export function estimateConservativeInputTokens(descriptionChars: number): number {
  const safeChars = Math.max(0, Math.ceil(descriptionChars));
  return safeChars + 4_000;
}

/**
 * Exact `BigInt` pico-USD ceiling calculation before calling Gemini.
 * Zero floating-point arithmetic.
 *   1 token * 1 micro-USD/1M = 1 pico-USD exactly.
 */
export function calculateMaxRequestCostPicoUsd(params: {
  readonly inputTokensUpperBound: number;
  readonly maxOutputTokens: number;
  readonly pricing?: ModelTokenPricingMicroUsd;
}): bigint {
  const pricing = params.pricing ?? GEMINI_35_FLASH_LITE_PRICING;
  const inTokens = BigInt(Math.max(0, Math.ceil(params.inputTokensUpperBound)));
  const outTokens = BigInt(Math.max(0, Math.ceil(params.maxOutputTokens)));

  return (
    inTokens * pricing.inputPer1MMicroUsd +
    outTokens * pricing.outputPer1MMicroUsd
  );
}

/**
 * Exact `BigInt` pico-USD cost computed from Gemini `usageMetadata`.
 * Uses `billableOutputTokenCount` (candidates + thinking) without double-counting.
 */
export function calculateActualCostPicoUsd(
  usage: Pick<
    IntakeUsageMetadata,
    "promptTokenCount" | "billableOutputTokenCount"
  >,
  pricing: ModelTokenPricingMicroUsd = GEMINI_35_FLASH_LITE_PRICING,
): bigint {
  const inTokens = BigInt(Math.max(0, Math.ceil(usage.promptTokenCount)));
  const outTokens = BigInt(
    Math.max(0, Math.ceil(usage.billableOutputTokenCount)),
  );
  return (
    inTokens * pricing.inputPer1MMicroUsd +
    outTokens * pricing.outputPer1MMicroUsd
  );
}

export function getUtcBudgetDate(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD in UTC
}
