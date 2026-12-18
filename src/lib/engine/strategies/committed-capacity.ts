import { picoUsdToNumber } from "@/lib/engine/precision";
import type { CommittedCapacityScenario } from "@/types/optimization";

const COMMITTED_CAPACITY_DISCOUNT_PERCENT = 20 as const;

/**
 * Strategy 5 — Meterline Hypothetical Committed-Capacity Scenario.
 * Models an illustrative flat 20% discount off eligible on-demand list-price
 * baseline spend only. Kept strictly separate from primary optimized totals
 * and never stacked with caching, batch, or off-peak discounts.
 */
export function buildCommittedCapacityScenario(params: {
  readonly eligibleListPriceMonthlyPicoUsd: bigint;
  readonly primaryOptimizedMonthlyPicoUsd: bigint;
}): CommittedCapacityScenario {
  const { eligibleListPriceMonthlyPicoUsd, primaryOptimizedMonthlyPicoUsd } =
    params;

  const monthlyDiscountPicoUsd =
    eligibleListPriceMonthlyPicoUsd > 0n
      ? (eligibleListPriceMonthlyPicoUsd * 20n) / 100n
      : 0n;
  const annualDiscountPicoUsd = monthlyDiscountPicoUsd * 12n;

  const monthlyCommittedCostPicoUsd =
    eligibleListPriceMonthlyPicoUsd - monthlyDiscountPicoUsd;
  const annualCommittedCostPicoUsd = monthlyCommittedCostPicoUsd * 12n;

  const beatsPrimaryOptimizedPlan =
    monthlyCommittedCostPicoUsd < primaryOptimizedMonthlyPicoUsd;
  const additionalMonthlySavingsOverPrimaryPicoUsd = beatsPrimaryOptimizedPlan
    ? primaryOptimizedMonthlyPicoUsd - monthlyCommittedCostPicoUsd
    : 0n;

  return {
    strategyId: "committed_capacity",
    scenarioLabel:
      "Illustrative Meterline Committed-Capacity Scenario (20% off eligible list price)",
    isCommercialProviderOffer: false,
    stacksWithOtherDiscounts: false,
    discountRatePercent: COMMITTED_CAPACITY_DISCOUNT_PERCENT,
    eligibleListPriceMonthlyPicoUsd,
    monthlyDiscountPicoUsd,
    annualDiscountPicoUsd,
    monthlyCommittedCostPicoUsd,
    annualCommittedCostPicoUsd,
    monthlyDiscountUsd: picoUsdToNumber(monthlyDiscountPicoUsd),
    annualDiscountUsd: picoUsdToNumber(annualDiscountPicoUsd),
    monthlyCommittedCostUsd: picoUsdToNumber(monthlyCommittedCostPicoUsd),
    annualCommittedCostUsd: picoUsdToNumber(annualCommittedCostPicoUsd),
    beatsPrimaryOptimizedPlan,
    additionalMonthlySavingsOverPrimaryPicoUsd,
    additionalMonthlySavingsOverPrimaryUsd: picoUsdToNumber(
      additionalMonthlySavingsOverPrimaryPicoUsd,
    ),
    eligibilityNotes:
      "Hypothetical flat 20% Meterline commitment benchmark off standard on-demand list spend. Not a commercial provider contract and does not stack with model downgrades, prompt caching, batch APIs, or DeepSeek off-peak discounts.",
    assumptions: [
      "Assumes flat 20% discount across 100% of baseline list-price spend in exchange for monthly/annual spend commitment.",
      "Kept separate from primary optimization savings so contractual capacity discounts never double-count with token-level optimizations.",
      "Real enterprise provider discounts vary by volume tier, reserved throughput (PTUs/GSUs), and contract term.",
    ],
  };
}
