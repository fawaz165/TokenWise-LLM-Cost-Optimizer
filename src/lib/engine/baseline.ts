import { getModelById } from "@/lib/pricing/catalog";
import { WorkloadListSchema, WorkloadSchema } from "@/lib/validation/workload";
import type {
  BaselineCalculationResponse,
  BaselineEngineIssue,
  PortfolioBaselineResponse,
  WorkloadBaselineResult,
} from "@/types/engine";
import { resolveModelLimitsAndRates } from "./limits";
import { calculateTokenCostPicoUsd, picoUsdToNumber } from "./precision";

export const BASELINE_ESTIMATE_DISCLOSURE =
  "Estimated standard on-demand baseline calculated from average token counts and verified list prices. Variable request lengths, hidden reasoning variance, regional/SLA multipliers, and actual provider invoices may differ.";

function mapZodIssues(
  issues: readonly { path: PropertyKey[]; message: string }[],
  code: "INVALID_WORKLOAD" | "INVALID_WORKLOAD_LIST",
  fallbackWorkloadId?: string,
): BaselineEngineIssue[] {
  return issues.map((issue) => ({
    code,
    ...(fallbackWorkloadId ? { workloadId: fallbackWorkloadId } : {}),
    ...(issue.path.length > 0 ? { field: issue.path.map(String).join(".") } : {}),
    message: issue.message,
  }));
}

/**
 * Computes the deterministic standard on-demand monthly and annual baseline
 * cost for a single validated workload, without applying optimization levers.
 */
export function calculateWorkloadBaseline(
  input: unknown,
): BaselineCalculationResponse {
  const parsed = WorkloadSchema.safeParse(input);
  if (!parsed.success) {
    const rawId =
      typeof input === "object" &&
      input !== null &&
      "id" in input &&
      typeof (input as { id?: unknown }).id === "string"
        ? (input as { id: string }).id
        : undefined;
    return {
      ok: false,
      issues: mapZodIssues(parsed.error.issues, "INVALID_WORKLOAD", rawId),
    };
  }

  const workload = parsed.data;
  const model = getModelById(workload.providerId, workload.modelId);
  if (!model) {
    return {
      ok: false,
      issues: [
        {
          code: "UNSUPPORTED_MODEL",
          workloadId: workload.id,
          field: "modelId",
          message: `Model "${workload.modelId}" under provider "${workload.providerId}" was not found in the pricing catalog.`,
        },
      ],
    };
  }

  if (!model.calculationReady) {
    return {
      ok: false,
      issues: [
        {
          code: "MODEL_NOT_CALCULATION_READY",
          workloadId: workload.id,
          field: "modelId",
          message: `Model "${model.displayName}" is not marked calculation-ready in the pricing catalog.`,
        },
      ],
    };
  }

  const limits = resolveModelLimitsAndRates(workload, model);
  if (!limits.ok) {
    return { ok: false, issues: limits.issues };
  }

  const requests = BigInt(workload.requestsPerMonth);
  const monthlyInputTokens = requests * BigInt(workload.avgInputTokens);
  const monthlyOutputTokens = requests * BigInt(workload.avgOutputTokens);
  const monthlyTotalTokens = monthlyInputTokens + monthlyOutputTokens;

  const monthlyInputCostPicoUsd = calculateTokenCostPicoUsd(
    monthlyInputTokens,
    limits.effectiveInputPricePer1M,
  );
  const monthlyOutputCostPicoUsd = calculateTokenCostPicoUsd(
    monthlyOutputTokens,
    limits.effectiveOutputPricePer1M,
  );
  const monthlyTotalCostPicoUsd =
    monthlyInputCostPicoUsd + monthlyOutputCostPicoUsd;
  const annualTotalCostPicoUsd = monthlyTotalCostPicoUsd * 12n;

  const result: WorkloadBaselineResult = {
    workloadId: workload.id,
    ...(workload.name ? { workloadName: workload.name } : {}),
    providerId: model.providerId,
    modelId: model.modelId,
    displayName: model.displayName,
    pricingVerifiedAt: model.verifiedAt,
    sourceUrl: model.sourceUrl,
    pricingTierApplied: limits.pricingTierApplied,
    thresholdTokensApplied: limits.thresholdTokensApplied,
    effectiveInputPricePer1M: limits.effectiveInputPricePer1M,
    effectiveOutputPricePer1M: limits.effectiveOutputPricePer1M,
    monthlyInputTokens,
    monthlyOutputTokens,
    monthlyTotalTokens,
    monthlyInputCostPicoUsd,
    monthlyOutputCostPicoUsd,
    monthlyTotalCostPicoUsd,
    annualTotalCostPicoUsd,
    monthlyInputCostUsd: picoUsdToNumber(monthlyInputCostPicoUsd),
    monthlyOutputCostUsd: picoUsdToNumber(monthlyOutputCostPicoUsd),
    monthlyTotalCostUsd: picoUsdToNumber(monthlyTotalCostPicoUsd),
    annualTotalCostUsd: picoUsdToNumber(annualTotalCostPicoUsd),
    assumptions: limits.assumptions,
    disclosure: BASELINE_ESTIMATE_DISCLOSURE,
  };

  return { ok: true, data: result };
}

/**
 * Computes deterministic aggregate baseline costs across multiple workloads
 * using BigInt token and pico-USD sums without intermediate currency rounding.
 */
export function calculatePortfolioBaseline(
  inputs: unknown,
): PortfolioBaselineResponse {
  const parsed = WorkloadListSchema.safeParse(inputs);
  if (!parsed.success) {
    return {
      ok: false,
      issues: mapZodIssues(parsed.error.issues, "INVALID_WORKLOAD_LIST"),
    };
  }

  const results: WorkloadBaselineResult[] = [];
  const allIssues: BaselineEngineIssue[] = [];

  for (const workload of parsed.data) {
    const itemRes = calculateWorkloadBaseline(workload);
    if (!itemRes.ok) {
      allIssues.push(...itemRes.issues);
    } else {
      results.push(itemRes.data);
    }
  }

  if (allIssues.length > 0) {
    return { ok: false, issues: allIssues };
  }

  let totalMonthlyRequests = 0n;
  let totalMonthlyInputTokens = 0n;
  let totalMonthlyOutputTokens = 0n;
  let totalMonthlyInputCostPicoUsd = 0n;
  let totalMonthlyOutputCostPicoUsd = 0n;

  for (let i = 0; i < results.length; i += 1) {
    const row = results[i]!;
    const rawWorkload = parsed.data[i]!;
    totalMonthlyRequests += BigInt(rawWorkload.requestsPerMonth);
    totalMonthlyInputTokens += row.monthlyInputTokens;
    totalMonthlyOutputTokens += row.monthlyOutputTokens;
    totalMonthlyInputCostPicoUsd += row.monthlyInputCostPicoUsd;
    totalMonthlyOutputCostPicoUsd += row.monthlyOutputCostPicoUsd;
  }

  const totalMonthlyTokens = totalMonthlyInputTokens + totalMonthlyOutputTokens;
  const totalMonthlyCostPicoUsd =
    totalMonthlyInputCostPicoUsd + totalMonthlyOutputCostPicoUsd;
  const totalAnnualCostPicoUsd = totalMonthlyCostPicoUsd * 12n;

  const pricingVerificationDates = Array.from(
    new Set(results.map((r) => r.pricingVerifiedAt)),
  ).sort();

  return {
    ok: true,
    data: {
      workloads: results,
      totalMonthlyRequests,
      totalMonthlyInputTokens,
      totalMonthlyOutputTokens,
      totalMonthlyTokens,
      totalMonthlyInputCostPicoUsd,
      totalMonthlyOutputCostPicoUsd,
      totalMonthlyCostPicoUsd,
      totalAnnualCostPicoUsd,
      totalMonthlyInputCostUsd: picoUsdToNumber(totalMonthlyInputCostPicoUsd),
      totalMonthlyOutputCostUsd: picoUsdToNumber(totalMonthlyOutputCostPicoUsd),
      totalMonthlyCostUsd: picoUsdToNumber(totalMonthlyCostPicoUsd),
      totalAnnualCostUsd: picoUsdToNumber(totalAnnualCostPicoUsd),
      pricingVerificationDates,
      disclosure: BASELINE_ESTIMATE_DISCLOSURE,
    },
  };
}
