import type { BaselineEngineIssue, PricingTierApplied } from "@/types/engine";
import type { ModelPricingEntry } from "@/types/pricing";
import type { Workload } from "@/types/workload";

export interface ResolvedModelLimitsAndRates {
  readonly ok: true;
  readonly pricingTierApplied: PricingTierApplied;
  readonly thresholdTokensApplied: number | null;
  readonly effectiveInputPricePer1M: number;
  readonly effectiveOutputPricePer1M: number;
  readonly assumptions: readonly string[];
}

export interface RejectedModelLimits {
  readonly ok: false;
  readonly issues: readonly BaselineEngineIssue[];
}

/**
 * Validates workload token lengths against verified model context and output
 * limits, and resolves active standard vs. whole-request long-context pricing.
 */
export function resolveModelLimitsAndRates(
  workload: Workload,
  model: ModelPricingEntry,
): ResolvedModelLimitsAndRates | RejectedModelLimits {
  const issues: BaselineEngineIssue[] = [];
  const combinedTokens = workload.avgInputTokens + workload.avgOutputTokens;

  if (combinedTokens > model.contextWindowTokens) {
    issues.push({
      code: "CONTEXT_WINDOW_EXCEEDED",
      workloadId: workload.id,
      field: "avgInputTokens",
      message: `${model.displayName} supports ${model.contextWindowTokens.toLocaleString(
        "en-US",
      )} combined input + output tokens per request, but workload averages ${combinedTokens.toLocaleString(
        "en-US",
      )} tokens (${workload.avgInputTokens.toLocaleString(
        "en-US",
      )} in + ${workload.avgOutputTokens.toLocaleString("en-US")} out).`,
    });
  }

  if (
    model.maxOutputTokens !== null &&
    workload.avgOutputTokens > model.maxOutputTokens
  ) {
    issues.push({
      code: "MAX_OUTPUT_EXCEEDED",
      workloadId: workload.id,
      field: "avgOutputTokens",
      message: `${model.displayName} caps standard output at ${model.maxOutputTokens.toLocaleString(
        "en-US",
      )} tokens per request, which is below workload average output (${workload.avgOutputTokens.toLocaleString(
        "en-US",
      )}).`,
    });
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const assumptions: string[] = [];

  if (model.maxOutputTokens === null) {
    assumptions.push(
      `Maximum output token cap for ${model.displayName} is unverified in official docs; validated against the ${model.contextWindowTokens.toLocaleString(
        "en-US",
      )}-token combined context window.`,
    );
  }

  // Resolve whole-request long-context pricing thresholds when verified.
  let pricingTierApplied: PricingTierApplied = "standard";
  let thresholdTokensApplied: number | null = null;
  let effectiveInputPricePer1M = model.inputPer1M;
  let effectiveOutputPricePer1M = model.outputPer1M;

  for (const condition of model.pricingConditions) {
    if (
      condition.kind === "context_threshold" &&
      condition.thresholdTokens !== undefined &&
      condition.altInputPer1M !== undefined &&
      condition.altOutputPer1M !== undefined &&
      workload.avgInputTokens > condition.thresholdTokens
    ) {
      pricingTierApplied = "long_context";
      thresholdTokensApplied = condition.thresholdTokens;
      effectiveInputPricePer1M = condition.altInputPer1M;
      effectiveOutputPricePer1M = condition.altOutputPer1M;
      assumptions.push(
        `Average input tokens (${workload.avgInputTokens.toLocaleString(
          "en-US",
        )}) exceed ${condition.thresholdTokens.toLocaleString(
          "en-US",
        )}; whole-request long-context rates ($${effectiveInputPricePer1M}/1M in, $${effectiveOutputPricePer1M}/1M out) apply to all tokens in the request.`,
      );
      break;
    }
  }

  if (model.providerId === "deepseek") {
    assumptions.push(
      "Baseline uses standard Peak-hour on-demand rates; DeepSeek off-peak UTC scheduling savings are modeled separately from baseline.",
    );
  }

  if (model.providerId === "mistral") {
    assumptions.push(
      "Baseline uses global USD standard rates without regional residency (+10%) or Priority SLA (1.75x) multipliers.",
    );
  }

  if (
    model.providerId === "google" &&
    model.modelId.startsWith("gemini-4-")
  ) {
    assumptions.push(
      "Validated against Gemini 4's 65,536 synchronous output limit (background long-decode mode up to 1,048,576 tokens not assumed).",
    );
  }

  return {
    ok: true,
    pricingTierApplied,
    thresholdTokensApplied,
    effectiveInputPricePer1M,
    effectiveOutputPricePer1M,
    assumptions,
  };
}
