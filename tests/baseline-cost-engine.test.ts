import { describe, expect, it } from "vitest";
import {
  BASELINE_ESTIMATE_DISCLOSURE,
  calculatePortfolioBaseline,
  calculateWorkloadBaseline,
} from "@/lib/engine/baseline";
import {
  calculateTokenCostPicoUsd,
  formatPicoUsdForDisplay,
  PICO_USD_PER_USD,
  picoUsdToDecimalString,
  serializePortfolioBaseline,
} from "@/lib/engine/precision";
import type { Workload } from "@/types/workload";

function makeWorkload(overrides: Partial<Workload> = {}): Workload {
  return {
    id: "w-1",
    name: "Test workload",
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 200,
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedPrefixPercent: 40,
    batchEligiblePercent: 0,
    ...overrides,
  };
}

describe("Deterministic baseline cost engine (Milestone 1)", () => {
  it("computes single-workload monthly and annual baseline costs with independent hand calculations", () => {
    // OpenAI GPT-6.3 Astra: $8.00/1M input, $40.00/1M output (<= 272K context)
    // Requests: 2,000,000; Input: 1,200; Output: 120
    // Monthly input tokens = 2,000,000 * 1,200 = 2,400,000,000 -> 2,400 * $8 = $19,200
    // Monthly output tokens = 2,000,000 * 120 = 240,000,000 -> 240 * $40 = $9,600
    // Total monthly = $28,800; Annual = $28,800 * 12 = $345,600
    const res = calculateWorkloadBaseline(
      makeWorkload({
        id: "support-triage",
        providerId: "openai",
        modelId: "gpt-6.3-astra",
        requestsPerMonth: 2_000_000,
        avgInputTokens: 1_200,
        avgOutputTokens: 120,
      }),
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.pricingTierApplied).toBe("standard");
    expect(res.data.monthlyInputTokens).toBe(2_400_000_000n);
    expect(res.data.monthlyOutputTokens).toBe(240_000_000n);
    expect(res.data.monthlyTotalTokens).toBe(2_640_000_000n);
    expect(res.data.monthlyInputCostPicoUsd).toBe(19_200n * PICO_USD_PER_USD);
    expect(res.data.monthlyOutputCostPicoUsd).toBe(9_600n * PICO_USD_PER_USD);
    expect(res.data.monthlyTotalCostPicoUsd).toBe(28_800n * PICO_USD_PER_USD);
    expect(res.data.annualTotalCostPicoUsd).toBe(345_600n * PICO_USD_PER_USD);
    expect(res.data.monthlyTotalCostUsd).toBe(28_800);
    expect(res.data.annualTotalCostUsd).toBe(345_600);
    expect(res.data.disclosure).toBe(BASELINE_ESTIMATE_DISCLOSURE);
  });

  it("aggregates multiple workloads without premature intermediate rounding", () => {
    // Workload 1: Groq openai/gpt-oss-20b ($0.17/1M in, $0.36/1M out)
    //   12,345 req * 100 in = 1,234,500 -> $0.209865
    //   12,345 req * 50 out = 617,250 -> $0.222210
    //   Total W1 = $0.432075
    // Workload 2: Anthropic claude-sonnet-5-5 ($2.00/1M in, $10.00/1M out)
    //   1,000 req * 1,500 in = 1,500,000 -> $3.00
    //   1,000 req * 300 out = 300,000 -> $3.00
    //   Total W2 = $6.00
    // Combined monthly = $6.432075; Annual = $77.1849
    const res = calculatePortfolioBaseline([
      makeWorkload({
        id: "w-groq",
        providerId: "groq",
        modelId: "openai/gpt-oss-20b",
        requestsPerMonth: 12_345,
        avgInputTokens: 100,
        avgOutputTokens: 50,
      }),
      makeWorkload({
        id: "w-claude",
        providerId: "anthropic",
        modelId: "claude-sonnet-5-5",
        requestsPerMonth: 1_000,
        avgInputTokens: 1_500,
        avgOutputTokens: 300,
      }),
    ]);

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.totalMonthlyRequests).toBe(13_345n);
    expect(res.data.totalMonthlyInputTokens).toBe(2_734_500n);
    expect(res.data.totalMonthlyOutputTokens).toBe(917_250n);
    expect(
      picoUsdToDecimalString(res.data.totalMonthlyCostPicoUsd),
    ).toBe("6.432075");
    expect(
      picoUsdToDecimalString(res.data.totalAnnualCostPicoUsd),
    ).toBe("77.1849");
    expect(res.data.totalMonthlyCostUsd).toBeCloseTo(6.432075, 10);
  });

  it("handles zero input tokens or zero output tokens cleanly", () => {
    const zeroInput = calculateWorkloadBaseline(
      makeWorkload({
        id: "zero-in",
        providerId: "openai",
        modelId: "gpt-6-luna", // $0.10 in, $0.50 out
        requestsPerMonth: 1_000_000,
        avgInputTokens: 0,
        avgOutputTokens: 100,
      }),
    );
    expect(zeroInput.ok).toBe(true);
    if (zeroInput.ok) {
      expect(zeroInput.data.monthlyInputCostPicoUsd).toBe(0n);
      // 100M output tokens * $0.50/1M = $50.00
      expect(picoUsdToDecimalString(zeroInput.data.monthlyTotalCostPicoUsd)).toBe(
        "50",
      );
    }

    const zeroOutput = calculateWorkloadBaseline(
      makeWorkload({
        id: "zero-out",
        providerId: "openai",
        modelId: "gpt-6-luna",
        requestsPerMonth: 1_000_000,
        avgInputTokens: 500,
        avgOutputTokens: 0,
      }),
    );
    expect(zeroOutput.ok).toBe(true);
    if (zeroOutput.ok) {
      expect(zeroOutput.data.monthlyOutputCostPicoUsd).toBe(0n);
      // 500M input tokens * $0.10/1M = $50.00
      expect(
        picoUsdToDecimalString(zeroOutput.data.monthlyTotalCostPicoUsd),
      ).toBe("50");
    }
  });

  it("enforces OpenAI 272K whole-request threshold boundaries accurately", () => {
    // At exactly 272,000 input tokens on gpt-6.2-sol -> standard ($2.00 in / $10.00 out)
    const atBoundary = calculateWorkloadBaseline(
      makeWorkload({
        id: "openai-272k",
        providerId: "openai",
        modelId: "gpt-6.2-sol",
        requestsPerMonth: 10,
        avgInputTokens: 272_000,
        avgOutputTokens: 1_000,
      }),
    );
    expect(atBoundary.ok).toBe(true);
    if (atBoundary.ok) {
      expect(atBoundary.data.pricingTierApplied).toBe("standard");
      expect(atBoundary.data.effectiveInputPricePer1M).toBe(2.0);
      expect(atBoundary.data.effectiveOutputPricePer1M).toBe(10.0);
      // 2.72M in * $2 = $5.44; 0.01M out * $10 = $0.10 -> $5.54
      expect(
        picoUsdToDecimalString(atBoundary.data.monthlyTotalCostPicoUsd),
      ).toBe("5.54");
    }

    // At 272,001 input tokens -> whole request moves to long-context ($4.00 in / $15.00 out)
    const aboveBoundary = calculateWorkloadBaseline(
      makeWorkload({
        id: "openai-over-272k",
        providerId: "openai",
        modelId: "gpt-6.2-sol",
        requestsPerMonth: 1_000,
        avgInputTokens: 272_001,
        avgOutputTokens: 1_000,
      }),
    );
    expect(aboveBoundary.ok).toBe(true);
    if (aboveBoundary.ok) {
      expect(aboveBoundary.data.pricingTierApplied).toBe("long_context");
      expect(aboveBoundary.data.thresholdTokensApplied).toBe(272_000);
      expect(aboveBoundary.data.effectiveInputPricePer1M).toBe(4.0);
      expect(aboveBoundary.data.effectiveOutputPricePer1M).toBe(15.0);
      // 272,001,000 in * $4/1M = $1,088.004; 1,000,000 out * $15/1M = $15.00 -> $1,103.004
      expect(
        picoUsdToDecimalString(aboveBoundary.data.monthlyTotalCostPicoUsd),
      ).toBe("1103.004");
    }
  });

  it("enforces Anthropic Haiku 5.5 100K prompt-length threshold boundaries accurately", () => {
    // At 100,000 input tokens -> $0.10/1M in, $0.50/1M out
    const atBoundary = calculateWorkloadBaseline(
      makeWorkload({
        id: "haiku-100k",
        providerId: "anthropic",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 10,
        avgInputTokens: 100_000,
        avgOutputTokens: 2_000,
      }),
    );
    expect(atBoundary.ok).toBe(true);
    if (atBoundary.ok) {
      expect(atBoundary.data.pricingTierApplied).toBe("standard");
      // 1M in * $0.10 = $0.10; 20K out * $0.50/1M = $0.01 -> $0.11
      expect(
        picoUsdToDecimalString(atBoundary.data.monthlyTotalCostPicoUsd),
      ).toBe("0.11");
    }

    // At 100,001 input tokens -> $0.50/1M in, $2.50/1M out for the entire request
    const aboveBoundary = calculateWorkloadBaseline(
      makeWorkload({
        id: "haiku-over-100k",
        providerId: "anthropic",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 1_000,
        avgInputTokens: 100_001,
        avgOutputTokens: 2_000,
      }),
    );
    expect(aboveBoundary.ok).toBe(true);
    if (aboveBoundary.ok) {
      expect(aboveBoundary.data.pricingTierApplied).toBe("long_context");
      expect(aboveBoundary.data.thresholdTokensApplied).toBe(100_000);
      expect(aboveBoundary.data.effectiveInputPricePer1M).toBe(0.5);
      expect(aboveBoundary.data.effectiveOutputPricePer1M).toBe(2.5);
      // 100,001,000 in * $0.50/1M = $50.0005; 2,000,000 out * $2.50/1M = $5.00 -> $55.0005
      expect(
        picoUsdToDecimalString(aboveBoundary.data.monthlyTotalCostPicoUsd),
      ).toBe("55.0005");
    }
  });

  it("rejects combined input + output context-window violations and max output violations", () => {
    // Groq openai/gpt-oss-120b has 131,072 combined context window
    const contextViolation = calculateWorkloadBaseline(
      makeWorkload({
        id: "too-wide",
        providerId: "groq",
        modelId: "openai/gpt-oss-120b",
        avgInputTokens: 100_000,
        avgOutputTokens: 31_073, // combined = 131,073 > 131,072
      }),
    );
    expect(contextViolation.ok).toBe(false);
    if (!contextViolation.ok) {
      expect(contextViolation.issues[0]?.code).toBe("CONTEXT_WINDOW_EXCEEDED");
    }

    // Groq qwen/qwen3.8-27b caps output at 16,384
    const outputViolation = calculateWorkloadBaseline(
      makeWorkload({
        id: "too-much-output",
        providerId: "groq",
        modelId: "qwen/qwen3.8-27b",
        avgInputTokens: 1_000,
        avgOutputTokens: 16_385,
      }),
    );
    expect(outputViolation.ok).toBe(false);
    if (!outputViolation.ok) {
      expect(outputViolation.issues[0]?.code).toBe("MAX_OUTPUT_EXCEEDED");
    }

    // Gemini 4 Carbon caps synchronous output at 65,536
    const geminiSyncCap = calculateWorkloadBaseline(
      makeWorkload({
        id: "gemini-sync-cap",
        providerId: "google",
        modelId: "gemini-4-carbon",
        avgInputTokens: 10_000,
        avgOutputTokens: 70_000,
      }),
    );
    expect(geminiSyncCap.ok).toBe(false);
    if (!geminiSyncCap.ok) {
      expect(geminiSyncCap.issues[0]?.code).toBe("MAX_OUTPUT_EXCEEDED");
    }
  });

  it("handles unverified model output limits transparently without inventing a cap", () => {
    // mistral-large-latest has verified 1,000,000 context window and null (unverified) maxOutputTokens
    const res = calculateWorkloadBaseline(
      makeWorkload({
        id: "mistral-unverified-out",
        providerId: "mistral",
        modelId: "mistral-large-latest",
        requestsPerMonth: 1_000,
        avgInputTokens: 50_000,
        avgOutputTokens: 150_000,
      }),
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(
      res.data.assumptions.some((note) =>
        note.includes("unverified in official docs"),
      ),
    ).toBe(true);
  });

  it("preserves exact BigInt precision for very large volumes exceeding Number.MAX_SAFE_INTEGER", () => {
    // 10 workloads * 1,000,000,000 req/mo * 1,000,000 in tokens = 10^16 tokens > MAX_SAFE_INTEGER (9.007e15)
    const hugeWorkloads = Array.from({ length: 10 }, (_, idx) =>
      makeWorkload({
        id: `huge-${idx}`,
        providerId: "openai",
        modelId: "gpt-6-luna", // $0.10 in, $0.50 out, 1,050,000 context
        requestsPerMonth: 1_000_000_000,
        avgInputTokens: 1_000_000,
        avgOutputTokens: 10_000,
      }),
    );

    const res = calculatePortfolioBaseline(hugeWorkloads);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.totalMonthlyInputTokens).toBe(10_000_000_000_000_000n);
    expect(res.data.totalMonthlyOutputTokens).toBe(100_000_000_000_000n);
    expect(res.data.workloads[0]?.pricingTierApplied).toBe("long_context");
    // 1,000,000 input tokens exceeds OpenAI's 272K cliff -> $0.20 in / $0.75 out
    // Input: 10^16 / 10^6 * $0.20 = $2,000,000,000
    // Output: 10^14 / 10^6 * $0.75 = $75,000,000
    // Total monthly = $2,075,000,000; Annual = $24,900,000,000
    expect(picoUsdToDecimalString(res.data.totalMonthlyCostPicoUsd)).toBe(
      "2075000000",
    );
    expect(picoUsdToDecimalString(res.data.totalAnnualCostPicoUsd)).toBe(
      "24900000000",
    );
  });

  it("maintains sub-cent micro-dollar precision and formats display currency accurately", () => {
    // 1 token at DeepSeek Flash ($0.30/1M input) = $0.0000003 (300,000 picoUsd)
    const tinyCostPico = calculateTokenCostPicoUsd(1n, 0.3);
    expect(tinyCostPico).toBe(300_000n);
    expect(picoUsdToDecimalString(tinyCostPico)).toBe("0.0000003");

    const singleSmall = calculateWorkloadBaseline(
      makeWorkload({
        id: "tiny",
        providerId: "deepseek",
        modelId: "deepseek-flash",
        requestsPerMonth: 10,
        avgInputTokens: 100,
        avgOutputTokens: 20,
      }),
    );
    expect(singleSmall.ok).toBe(true);
    if (!singleSmall.ok) return;

    // 1,000 in * $0.30/1M = $0.0003; 200 out * $1.20/1M = $0.00024 -> $0.00054
    expect(
      picoUsdToDecimalString(singleSmall.data.monthlyTotalCostPicoUsd),
    ).toBe("0.00054");
    expect(
      formatPicoUsdForDisplay(singleSmall.data.monthlyTotalCostPicoUsd),
    ).toBe("$0.00054");
    expect(formatPicoUsdForDisplay(0n)).toBe("$0.00");
  });

  it("rejects invalid numbers, NaN, Infinity, mismatched models, and duplicate IDs", () => {
    expect(
      calculateWorkloadBaseline(
        makeWorkload({ requestsPerMonth: Number.NaN }),
      ).ok,
    ).toBe(false);
    expect(
      calculateWorkloadBaseline(
        makeWorkload({ requestsPerMonth: Number.POSITIVE_INFINITY }),
      ).ok,
    ).toBe(false);
    expect(
      calculateWorkloadBaseline(makeWorkload({ avgInputTokens: -5 })).ok,
    ).toBe(false);
    expect(
      calculateWorkloadBaseline(
        makeWorkload({ avgInputTokens: 0, avgOutputTokens: 0 }),
      ).ok,
    ).toBe(false);
    expect(
      calculateWorkloadBaseline(
        makeWorkload({ providerId: "openai", modelId: "claude-sonnet-5-5" }),
      ).ok,
    ).toBe(false);

    const dupIds = calculatePortfolioBaseline([
      makeWorkload({ id: "dup" }),
      makeWorkload({ id: "dup" }),
    ]);
    expect(dupIds.ok).toBe(false);
  });

  it("serializes BigInt results safely to JSON without losing exact totals", () => {
    const res = calculatePortfolioBaseline([
      makeWorkload({
        id: "json-safe",
        providerId: "anthropic",
        modelId: "claude-opus-5-5",
        requestsPerMonth: 1_000_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 250,
      }),
    ]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    // Raw object contains BigInt and cannot be JSON.stringified directly
    expect(() => JSON.stringify(res.data)).toThrow(TypeError);

    // Serialized boundary succeeds cleanly in JSON.stringify
    const dto = serializePortfolioBaseline(res.data);
    const json = JSON.stringify(dto);
    const parsed = JSON.parse(json) as typeof dto;

    expect(parsed.totalMonthlyInputTokens).toBe("1000000000");
    expect(parsed.totalMonthlyOutputTokens).toBe("250000000");
    // 1B in * $4/1M = $4,000; 250M out * $20/1M = $5,000 -> $9,000/mo, $108,000/yr
    expect(parsed.totalMonthlyCostUsdExact).toBe("9000");
    expect(parsed.totalAnnualCostUsdExact).toBe("108000");
    expect(parsed.totalMonthlyCostUsd).toBe(9000);
  });
});
