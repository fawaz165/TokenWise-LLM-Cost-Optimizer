import type {
  PortfolioBaselineResult,
  SerializedPortfolioBaselineResult,
  SerializedWorkloadBaselineResult,
  WorkloadBaselineResult,
} from "@/types/engine";

/**
 * 1 USD = 10^12 pico-USD.
 * Because catalog prices per 1M tokens are multiplied by 10^6 (micro-USD per 1M),
 * multiplying exact BigInt token counts by micro-USD/1M prices produces exact
 * pico-USD costs with zero division and zero intermediate rounding loss.
 */
export const PICO_USD_SCALE = 12;
export const PICO_USD_PER_USD = 1_000_000_000_000n;
const PRICE_MICRO_DECIMALS = 6;

/**
 * Converts a finite non-negative USD/1M price (e.g., 0.003, 1.875, 40)
 * into exact integer micro-USD per 1M tokens using decimal string parsing.
 */
export function pricePer1MToMicroUsd(pricePer1M: number): bigint {
  if (!Number.isFinite(pricePer1M) || pricePer1M < 0) {
    throw new RangeError(
      `Price per 1M tokens must be a finite non-negative number (received ${String(pricePer1M)}).`,
    );
  }

  const normalized = pricePer1M.toString();
  if (normalized.includes("e") || normalized.includes("E")) {
    const fixed = pricePer1M.toFixed(PRICE_MICRO_DECIMALS);
    const [whole = "0", frac = ""] = fixed.split(".");
    return (
      BigInt(whole) * 1_000_000n +
      BigInt(frac.padEnd(PRICE_MICRO_DECIMALS, "0").slice(0, PRICE_MICRO_DECIMALS))
    );
  }

  const [whole = "0", frac = ""] = normalized.split(".");
  if (frac.length > PRICE_MICRO_DECIMALS) {
    throw new RangeError(
      `Price per 1M tokens (${normalized}) exceeds ${PRICE_MICRO_DECIMALS} decimal precision.`,
    );
  }
  return (
    BigInt(whole) * 1_000_000n +
    BigInt(frac.padEnd(PRICE_MICRO_DECIMALS, "0"))
  );
}

/**
 * Computes exact cost in pico-USD: tokens * pricePer1M * 10^6.
 */
export function calculateTokenCostPicoUsd(
  tokens: bigint,
  pricePer1M: number,
): bigint {
  if (tokens < 0n) {
    throw new RangeError("Token count cannot be negative.");
  }
  if (tokens === 0n) {
    return 0n;
  }
  return tokens * pricePer1MToMicroUsd(pricePer1M);
}

/**
 * Formats an exact pico-USD BigInt into a canonical decimal USD string
 * without intermediate floating-point rounding.
 */
export function picoUsdToDecimalString(picoUsd: bigint): string {
  if (picoUsd < 0n) {
    return `-${picoUsdToDecimalString(-picoUsd)}`;
  }
  if (picoUsd === 0n) {
    return "0";
  }
  const whole = picoUsd / PICO_USD_PER_USD;
  const remainder = picoUsd % PICO_USD_PER_USD;
  if (remainder === 0n) {
    return whole.toString();
  }
  const frac = remainder
    .toString()
    .padStart(PICO_USD_SCALE, "0")
    .replace(/0+$/, "");
  return `${whole.toString()}.${frac}`;
}

export function picoUsdToNumber(picoUsd: bigint): number {
  return Number(picoUsdToDecimalString(picoUsd));
}

/**
 * Display-only currency formatter.
 * Formats 0n strictly as "$0.00", guards sub-micro-dollar non-zero amounts
 * ("< $0.000001") so non-zero costs never display as zero, preserves up to 6
 * decimal places under $0.01, and formats >= $0.01 to 2 decimal places.
 */
export function formatPicoUsdForDisplay(picoUsd: bigint): string {
  if (picoUsd === 0n) {
    return "$0.00";
  }
  const absPico = picoUsd < 0n ? -picoUsd : picoUsd;
  const sign = picoUsd < 0n ? "-" : "";
  // 1 micro-USD = 1,000,000n pico-USD ($0.000001)
  if (absPico < 1_000_000n) {
    return picoUsd < 0n ? "> -$0.000001" : "< $0.000001";
  }
  const numeric = picoUsdToNumber(absPico);
  if (numeric < 0.01) {
    return `${sign}$${numeric.toFixed(6).replace(/0+$/, "").replace(/\.$/, ".00")}`;
  }
  return `${sign}${new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric)}`;
}

export function serializeWorkloadBaseline(
  result: WorkloadBaselineResult,
): SerializedWorkloadBaselineResult {
  return {
    workloadId: result.workloadId,
    ...(result.workloadName !== undefined
      ? { workloadName: result.workloadName }
      : {}),
    providerId: result.providerId,
    modelId: result.modelId,
    displayName: result.displayName,
    pricingVerifiedAt: result.pricingVerifiedAt,
    sourceUrl: result.sourceUrl,
    pricingTierApplied: result.pricingTierApplied,
    thresholdTokensApplied: result.thresholdTokensApplied,
    effectiveInputPricePer1M: result.effectiveInputPricePer1M,
    effectiveOutputPricePer1M: result.effectiveOutputPricePer1M,
    monthlyInputTokens: result.monthlyInputTokens.toString(),
    monthlyOutputTokens: result.monthlyOutputTokens.toString(),
    monthlyTotalTokens: result.monthlyTotalTokens.toString(),
    monthlyInputCostPicoUsd: result.monthlyInputCostPicoUsd.toString(),
    monthlyOutputCostPicoUsd: result.monthlyOutputCostPicoUsd.toString(),
    monthlyTotalCostPicoUsd: result.monthlyTotalCostPicoUsd.toString(),
    annualTotalCostPicoUsd: result.annualTotalCostPicoUsd.toString(),
    monthlyInputCostUsdExact: picoUsdToDecimalString(
      result.monthlyInputCostPicoUsd,
    ),
    monthlyOutputCostUsdExact: picoUsdToDecimalString(
      result.monthlyOutputCostPicoUsd,
    ),
    monthlyTotalCostUsdExact: picoUsdToDecimalString(
      result.monthlyTotalCostPicoUsd,
    ),
    annualTotalCostUsdExact: picoUsdToDecimalString(
      result.annualTotalCostPicoUsd,
    ),
    monthlyInputCostUsd: result.monthlyInputCostUsd,
    monthlyOutputCostUsd: result.monthlyOutputCostUsd,
    monthlyTotalCostUsd: result.monthlyTotalCostUsd,
    annualTotalCostUsd: result.annualTotalCostUsd,
    assumptions: [...result.assumptions],
    disclosure: result.disclosure,
  };
}

export function serializePortfolioBaseline(
  result: PortfolioBaselineResult,
): SerializedPortfolioBaselineResult {
  return {
    workloads: result.workloads.map(serializeWorkloadBaseline),
    totalMonthlyRequests: result.totalMonthlyRequests.toString(),
    totalMonthlyInputTokens: result.totalMonthlyInputTokens.toString(),
    totalMonthlyOutputTokens: result.totalMonthlyOutputTokens.toString(),
    totalMonthlyTokens: result.totalMonthlyTokens.toString(),
    totalMonthlyInputCostPicoUsd: result.totalMonthlyInputCostPicoUsd.toString(),
    totalMonthlyOutputCostPicoUsd:
      result.totalMonthlyOutputCostPicoUsd.toString(),
    totalMonthlyCostPicoUsd: result.totalMonthlyCostPicoUsd.toString(),
    totalAnnualCostPicoUsd: result.totalAnnualCostPicoUsd.toString(),
    totalMonthlyInputCostUsdExact: picoUsdToDecimalString(
      result.totalMonthlyInputCostPicoUsd,
    ),
    totalMonthlyOutputCostUsdExact: picoUsdToDecimalString(
      result.totalMonthlyOutputCostPicoUsd,
    ),
    totalMonthlyCostUsdExact: picoUsdToDecimalString(
      result.totalMonthlyCostPicoUsd,
    ),
    totalAnnualCostUsdExact: picoUsdToDecimalString(
      result.totalAnnualCostPicoUsd,
    ),
    totalMonthlyInputCostUsd: result.totalMonthlyInputCostUsd,
    totalMonthlyOutputCostUsd: result.totalMonthlyOutputCostUsd,
    totalMonthlyCostUsd: result.totalMonthlyCostUsd,
    totalAnnualCostUsd: result.totalAnnualCostUsd,
    pricingVerificationDates: [...result.pricingVerificationDates],
    disclosure: result.disclosure,
  };
}
