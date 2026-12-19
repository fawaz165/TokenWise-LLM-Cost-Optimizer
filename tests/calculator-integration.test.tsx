import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OptimizationResultsPanel } from "@/components/calculator/OptimizationResultsPanel";
import { WorkloadResultCard } from "@/components/calculator/WorkloadResultCard";
import { IllustrativePreview } from "@/components/landing/IllustrativePreview";
import {
  CalculatorAssumptionsSchema,
  DEFAULT_CALCULATOR_ASSUMPTIONS,
  runCalculatorAnalysis,
} from "@/lib/engine/calculator-runner";
import { optimizeWorkload } from "@/lib/engine/optimization";
import {
  formatPicoUsdForDisplay,
  PICO_USD_PER_USD,
} from "@/lib/engine/precision";
import { EXAMPLE_WORKLOADS } from "@/lib/utils/workloads";

describe("Calculator Integration & Landing Preview (Day 2 Milestone 4)", () => {
  it("runs deterministic multi-workload calculator analysis and reconciles strategy savings", () => {
    const res = runCalculatorAnalysis([...EXAMPLE_WORKLOADS]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const { baseline, optimization } = res.data;
    expect(baseline.workloads).toHaveLength(2);
    expect(optimization.workloads).toHaveLength(2);

    // Example 1: gpt-6.3-astra -> claude-haiku-5-5 on classification_extraction
    expect(optimization.workloads[0]?.primaryTargetModelId).toBe(
      "claude-haiku-5-5",
    );
    // Example 2: claude-opus-5-5 -> must_stay_frontier (no cheaper Frontier on code_generation) -> retains Opus + caches
    expect(optimization.workloads[1]?.primaryTargetModelId).toBe(
      "claude-opus-5-5",
    );

    const sb = optimization.strategyBreakdown;
    const sum =
      sb.modelDowngradePicoUsd +
      sb.multiTierRoutingPicoUsd +
      sb.promptCachingPicoUsd +
      sb.batchProcessingPicoUsd +
      sb.deepseekOffPeakPicoUsd;
    expect(sum).toBe(optimization.monthlySavingsPicoUsd);
    expect(optimization.annualSavingsPicoUsd).toBe(
      optimization.monthlySavingsPicoUsd * 12n,
    );
  });

  it("formats currency cleanly across zero, sub-micro-dollar, sub-cent, and large USD values", () => {
    expect(formatPicoUsdForDisplay(0n)).toBe("$0.00");
    // 500,000 picoUSD = $0.0000005 (> 0n, must never display as $0.00)
    expect(formatPicoUsdForDisplay(500_000n)).toBe("< $0.000001");
    expect(formatPicoUsdForDisplay(123_000_000n)).toBe("$0.000123");
    expect(formatPicoUsdForDisplay(3_500_000n)).toBe("$0.000003");
    expect(formatPicoUsdForDisplay(4_000_000n)).toBe("$0.000004");
    expect(formatPicoUsdForDisplay(3_500_000_000_000n)).toBe("$3.50");
    expect(formatPicoUsdForDisplay(28_800n * PICO_USD_PER_USD)).toBe(
      "$28,800.00",
    );
  });

  it("rejects invalid context-window and max-output-token combinations cleanly", () => {
    const contextRes = runCalculatorAnalysis([
      {
        id: "ctx-over",
        providerId: "openai",
        modelId: "gpt-6.3-astra",
        requestsPerMonth: 1_000,
        avgInputTokens: 1_000_000,
        avgOutputTokens: 100_000, // 1.1M > 1,050,000 contextWindowTokens
        taskType: "rag_qa",
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixPercent: 0,
        batchEligiblePercent: 0,
      },
    ]);
    expect(contextRes.ok).toBe(false);
    if (!contextRes.ok) {
      expect(contextRes.issues[0]?.code).toBe("CONTEXT_WINDOW_EXCEEDED");
    }

    const outputRes = runCalculatorAnalysis([
      {
        id: "out-over",
        providerId: "google",
        modelId: "gemini-4-carbon",
        requestsPerMonth: 1_000,
        avgInputTokens: 5_000,
        avgOutputTokens: 66_000, // > 65,536 synchronous maxOutputTokens
        taskType: "summarisation",
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixPercent: 0,
        batchEligiblePercent: 0,
      },
    ]);
    expect(outputRes.ok).toBe(false);
    if (!outputRes.ok) {
      expect(outputRes.issues[0]?.code).toBe("MAX_OUTPUT_EXCEEDED");
    }
  });

  it("validates assumptions schema and updates optimization results deterministically when assumptions change", () => {
    expect(
      CalculatorAssumptionsSchema.safeParse({
        ...DEFAULT_CALCULATOR_ASSUMPTIONS,
        cacheHitRatePercent: 101,
      }).success,
    ).toBe(false);
    expect(
      CalculatorAssumptionsSchema.safeParse({
        ...DEFAULT_CALCULATOR_ASSUMPTIONS,
        cacheStorageHoursPerMonth: 12.5,
      }).success,
    ).toBe(false);

    const w = [
      {
        id: "assume-recalc",
        providerId: "anthropic" as const,
        modelId: "claude-opus-5-5",
        requestsPerMonth: 10_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 200,
        taskType: "summarisation" as const,
        qualityRequirement: "must_stay_frontier" as const,
        repeatedPrefixPercent: 60,
        batchEligiblePercent: 0,
      },
    ];

    const res80 = runCalculatorAnalysis(w, {
      ...DEFAULT_CALCULATOR_ASSUMPTIONS,
      cacheHitRatePercent: 80,
    });
    const res95 = runCalculatorAnalysis(w, {
      ...DEFAULT_CALCULATOR_ASSUMPTIONS,
      cacheHitRatePercent: 95,
    });
    expect(res80.ok && res95.ok).toBe(true);
    if (!res80.ok || !res95.ok) return;
    expect(res95.data.optimization.monthlySavingsPicoUsd).toBeGreaterThan(
      res80.data.optimization.monthlySavingsPicoUsd,
    );
  });

  it("renders OptimizationResultsPanel and WorkloadResultCard with zero-savings, provisional separation, mismatch warning, and committed capacity card", () => {
    // 1. Provisional labeling + committed capacity separation + mismatch warning
    const mixedRes = runCalculatorAnalysis([
      {
        id: "prov-and-mismatch",
        name: "Support Chat",
        providerId: "openai",
        modelId: "gpt-6-luna",
        requestsPerMonth: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        taskType: "chat",
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixPercent: 0,
        batchEligiblePercent: 0,
      },
      {
        id: "prov-alt-only",
        name: "Routing Preview",
        providerId: "google",
        modelId: "gemini-4-hydrogen",
        requestsPerMonth: 100_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        taskType: "chat",
        qualityRequirement: "good_enough",
        repeatedPrefixPercent: 0,
        batchEligiblePercent: 0,
      },
    ]);
    expect(mixedRes.ok).toBe(true);
    if (!mixedRes.ok) return;

    const panelHtml = renderToStaticMarkup(
      <OptimizationResultsPanel
        result={mixedRes.data.optimization}
        assumptions={DEFAULT_CALCULATOR_ASSUMPTIONS}
        onAssumptionsChange={() => {}}
        onEditWorkloads={() => {}}
      />,
    );
    expect(panelHtml).toContain("Estimated optimization savings");
    expect(panelHtml).toContain("Separate provisional opportunities");
    expect(panelHtml).toContain("Illustrative Meterline Committed-Capacity");
    expect(panelHtml).toContain("Does not stack with primary token optimizations");

    const card0Html = renderToStaticMarkup(
      <WorkloadResultCard
        workload={mixedRes.data.optimization.workloads[0]!}
        index={0}
      />,
    );
    expect(card0Html).toContain("Quality requirement mismatch");
    expect(card0Html).toContain("GPT-6 Luna");

    const card1Html = renderToStaticMarkup(
      <WorkloadResultCard
        workload={mixedRes.data.optimization.workloads[1]!}
        index={1}
      />,
    );
    expect(card1Html).toContain("Provisional");
    expect(card1Html).toContain("Separate provisional upside");
  });

  it("renders IllustrativePreview directly from deterministic engine output for EXAMPLE_WORKLOADS[0]", () => {
    const engineRes = optimizeWorkload(EXAMPLE_WORKLOADS[0]!);
    expect(engineRes.ok).toBe(true);
    if (!engineRes.ok) return;

    const html = renderToStaticMarkup(<IllustrativePreview />);
    expect(html).toContain("Illustrative Engine Example");
    expect(html).toContain(
      formatPicoUsdForDisplay(engineRes.data.baselineMonthlyCostPicoUsd),
    );
    expect(html).toContain(
      formatPicoUsdForDisplay(engineRes.data.optimizedMonthlyCostPicoUsd),
    );
    expect(html).toContain(engineRes.data.primaryTargetDisplayName);
    expect(html).toContain("Reproduce in calculator");
    expect(html).not.toContain("`");
  });

  it("uses container-responsive KPI grid and renders million/billion USD values cleanly without truncation", () => {
    const hugeRes = runCalculatorAnalysis([
      {
        id: "huge-kpi-check",
        providerId: "openai",
        modelId: "gpt-6.3-astra",
        requestsPerMonth: 100_000_000,
        avgInputTokens: 20_000,
        avgOutputTokens: 5_000,
        taskType: "code_generation",
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixPercent: 50,
        batchEligiblePercent: 100,
      },
    ]);
    expect(hugeRes.ok).toBe(true);
    if (!hugeRes.ok) return;

    const html = renderToStaticMarkup(
      <OptimizationResultsPanel
        result={hugeRes.data.optimization}
        assumptions={DEFAULT_CALCULATOR_ASSUMPTIONS}
        onAssumptionsChange={() => {}}
        onEditWorkloads={() => {}}
      />,
    );
    expect(html).toContain("@container");
    expect(html).toContain("@md:grid-cols-2");
    expect(html).toContain("@5xl:grid-cols-4");
    expect(html).toContain(
      formatPicoUsdForDisplay(hugeRes.data.optimization.baselineMonthlyCostPicoUsd),
    );
    expect(html).toContain(
      formatPicoUsdForDisplay(hugeRes.data.optimization.annualSavingsPicoUsd),
    );
  });
});
