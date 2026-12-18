import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MODEL_TASK_PLACEMENTS } from "@/data/model-tiers";
import { PICO_USD_PER_USD } from "@/lib/engine/precision";
import {
  computeSavingsPercentage,
  recommendPortfolioModels,
  recommendWorkloadModels,
  serializePortfolioRecommendations,
  serializeWorkloadRecommendation,
} from "@/lib/engine/recommendations";
import type { TaskType } from "@/types/workload";

function usdToPico(usd: number): bigint {
  // Helper for hand-calculated exact USD -> picoUSD assertions in tests.
  return BigInt(Math.round(usd * 1_000_000)) * 1_000_000n;
}

describe("Task-aware model quality recommendations (Day 2 Milestone 2)", () => {
  it("supports all six task types and returns task-appropriate recommendations", () => {
    const taskTypes: TaskType[] = [
      "chat",
      "classification_extraction",
      "summarisation",
      "code_generation",
      "rag_qa",
      "agentic_multi_step",
    ];

    for (const taskType of taskTypes) {
      const placements = MODEL_TASK_PLACEMENTS.filter(
        (p) => p.taskType === taskType,
      );
      expect(placements.length).toBeGreaterThanOrEqual(8);

      const res = recommendWorkloadModels({
        id: `task-${taskType}`,
        providerId: "anthropic",
        modelId: "claude-opus-5-5",
        requestsPerMonth: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        taskType,
        qualityRequirement: "good_enough",
        repeatedPrefixPercent: 0,
        batchEligiblePercent: 0,
      });

      expect(res.ok).toBe(true);
      if (!res.ok) continue;

      expect(res.data.taskType).toBe(taskType);
      expect(res.data.currentModelMeetsQualityRequirement).toBe(true);
      expect(res.data.qualityMismatchWarning).toBeNull();
      expect(res.data.recommendedAction).toBe("switch_model");
      expect(res.data.recommendedModel).not.toBeNull();
      expect(res.data.alternatives.length).toBeLessThanOrEqual(3);
      expect(res.data.alternatives.length).toBeGreaterThan(0);
    }
  });

  it("enforces all three quality requirements and preserves Frontier tier when requested", () => {
    const base = {
      id: "frontier-check",
      providerId: "openai" as const,
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "code_generation" as const,
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    };

    const frontier = recommendWorkloadModels({
      ...base,
      qualityRequirement: "must_stay_frontier",
    });
    expect(frontier.ok).toBe(true);
    if (!frontier.ok) return;
    expect(
      frontier.data.alternatives.every((a) => a.taskQualityTier === "frontier"),
    ).toBe(true);
    expect(frontier.data.alternatives).toHaveLength(2);
    expect(frontier.data.alternatives[0]?.modelId).toBe("claude-opus-5-5");
    expect(frontier.data.alternatives[1]?.modelId).toBe("gemini-4-carbon");
    expect(frontier.data.fewerAlternativesReason).toContain("Only 2 eligible");

    const capable = recommendWorkloadModels({
      ...base,
      qualityRequirement: "good_enough",
    });
    expect(capable.ok).toBe(true);
    if (!capable.ok) return;
    expect(
      capable.data.alternatives.every(
        (a) =>
          a.taskQualityTier === "capable" || a.taskQualityTier === "frontier",
      ),
    ).toBe(true);
    // For code_generation (Capable): mistral-large-latest ($175/mo) is provisional (unverified maxOutputTokens),
    // so primary verified recommendation selects deepseek-v4-pro ($1.32/$3.96 => $330/mo), while keeping
    // mistral-large-latest in alternatives + separate provisional opportunity ($155/mo additional upside).
    expect(capable.data.recommendedModel?.modelId).toBe("deepseek-v4-pro");
    expect(capable.data.recommendedModel?.recommendationConfidence).toBe(
      "verified",
    );
    expect(capable.data.recommendedModel?.estimatedMonthlyCostPicoUsd).toBe(
      330n * PICO_USD_PER_USD,
    );
    expect(capable.data.bestProvisionalAlternative?.modelId).toBe(
      "mistral-large-latest",
    );
    expect(capable.data.provisionalAdditionalMonthlySavingsPicoUsd).toBe(
      155n * PICO_USD_PER_USD,
    );

    const economy = recommendWorkloadModels({
      ...base,
      qualityRequirement: "cheapest_that_works",
    });
    expect(economy.ok).toBe(true);
    if (!economy.ok) return;
    // For code_generation (Economy): claude-haiku-5-5 ($0.10/$0.50 <=100K) = 100*0.10 + 50*0.50 = $35/mo
    expect(economy.data.recommendedModel?.modelId).toBe("claude-haiku-5-5");
    expect(economy.data.recommendedModel?.taskQualityTier).toBe("economy");
    expect(economy.data.recommendedModel?.estimatedMonthlyCostPicoUsd).toBe(
      35n * PICO_USD_PER_USD,
    );
  });

  it("changes recommendations by task type for the same workload and quality requirement", () => {
    const shared = {
      id: "task-diff",
      providerId: "openai" as const,
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 100_000, // 100M input, 50M output
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      qualityRequirement: "good_enough" as const,
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    };

    const chatRes = recommendWorkloadModels({ ...shared, taskType: "chat" });
    const codeRes = recommendWorkloadModels({
      ...shared,
      taskType: "code_generation",
    });

    expect(chatRes.ok && codeRes.ok).toBe(true);
    if (!chatRes.ok || !codeRes.ok) return;

    // On chat, mistral-small-latest ($0.15/$0.60 => $45/mo) and gemini-4-hydrogen ($525/mo) rank #1/#2
    expect(chatRes.data.alternatives.map((a) => a.modelId)).toEqual([
      "mistral-small-latest",
      "gemini-4-hydrogen",
      "claude-sonnet-5-5",
    ]);
    // On code_generation, mistral-large-latest ($175/mo) and deepseek-v4-pro ($330/mo) rank #1/#2
    expect(codeRes.data.alternatives.map((a) => a.modelId)).toEqual([
      "mistral-large-latest",
      "deepseek-v4-pro",
      "claude-sonnet-5-5",
    ]);
  });

  it("selects the cheapest eligible model with exact hand-calculated savings and top-3 cap", () => {
    // 10,000 req/mo * (1,000 in, 500 out) = 10M input, 5M output
    // Current: claude-opus-5-5 ($4/$20) => $40 + $100 = $140/mo ($1,680/yr)
    // Candidate #1: ministral-8b-latest ($0.15/$0.15) => $1.50 + $0.75 = $2.25/mo ($27/yr)
    // Candidate #2/#3 tie at $3.50/mo: claude-haiku-5-5 (verified), gpt-6-luna (verified)
    // ministral-3b-latest ($0.10/$0.10) must be excluded (pending_research)
    const res = recommendWorkloadModels({
      id: "classify-1",
      name: "Ticket Classifier",
      providerId: "anthropic",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "classification_extraction",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 40,
      batchEligiblePercent: 50,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.alternatives).toHaveLength(3);
    expect(res.data.alternatives.map((a) => a.rank)).toEqual([1, 2, 3]);
    expect(res.data.alternatives.map((a) => a.modelId)).toEqual([
      "ministral-8b-latest",
      "claude-haiku-5-5",
      "gpt-6-luna",
    ]);

    // Primary verified recommendation selects claude-haiku-5-5 ($3.50/mo, verified);
    // ministral-8b-latest ($2.25/mo, provisional) is preserved as rank #1 alternative
    // and reported separately in bestProvisionalAlternative ($1.25/mo additional upside).
    const primary = res.data.recommendedModel!;
    expect(primary.modelId).toBe("claude-haiku-5-5");
    expect(primary.rank).toBe(2);
    expect(primary.recommendationConfidence).toBe("verified");
    expect(primary.estimatedMonthlyCostPicoUsd).toBe(usdToPico(3.5));
    expect(primary.monthlySavingsPicoUsd).toBe(usdToPico(136.5));
    expect(primary.annualSavingsPicoUsd).toBe(usdToPico(1638));

    const prov = res.data.bestProvisionalAlternative!;
    expect(prov.modelId).toBe("ministral-8b-latest");
    expect(prov.estimatedMonthlyCostPicoUsd).toBe(usdToPico(2.25));
    expect(prov.recommendationConfidence).toBe("provisional");
    expect(prov.outputLimitVerified).toBe(false);
    expect(res.data.provisionalAdditionalMonthlySavingsPicoUsd).toBe(
      usdToPico(1.25),
    );
    expect(res.data.provisionalAdditionalAnnualSavingsPicoUsd).toBe(
      usdToPico(15),
    );

    // Ensure pending research model ministral-3b-latest was explicitly rejected
    const rejectedIds = res.data.rejectedCandidateSummary.map((r) => r.modelId);
    expect(rejectedIds).toContain("ministral-3b-latest");
  });

  it("excludes candidates exceeding combined context-window limits", () => {
    // Combined = 140,000 + 10,000 = 150,000 tokens -> exceeds Groq's 131,072 context limit
    const res = recommendWorkloadModels({
      id: "rag-long",
      providerId: "anthropic",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 1_000,
      avgInputTokens: 140_000,
      avgOutputTokens: 10_000,
      taskType: "rag_qa",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const altIds = res.data.alternatives.map((a) => a.modelId);
    expect(altIds).not.toContain("openai/gpt-oss-120b");

    const groqRejection = res.data.rejectedCandidateSummary.find(
      (r) => r.modelId === "openai/gpt-oss-120b",
    );
    expect(groqRejection?.reason).toContain("combined input + output tokens");
  });

  it("excludes candidates whose verified maxOutputTokens cap is below workload output", () => {
    // avgOutputTokens = 70,000 exceeds Gemini 4 (65,536) and Gemini 3.5 Flash-Lite (64,000)
    const res = recommendWorkloadModels({
      id: "long-summary-out",
      providerId: "anthropic",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 1_000,
      avgInputTokens: 20_000,
      avgOutputTokens: 70_000,
      taskType: "summarisation",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const altIds = res.data.alternatives.map((a) => a.modelId);
    expect(altIds).not.toContain("gemini-4-hydrogen");
    expect(altIds).not.toContain("gemini-3.5-flash-lite");
    expect(altIds).toContain("gpt-6-luna");

    const rejectedIds = res.data.rejectedCandidateSummary.map((r) => r.modelId);
    expect(rejectedIds).toContain("gemini-4-hydrogen");
    expect(rejectedIds).toContain("gemini-3.5-flash-lite");
  });

  it("flags unverified maxOutputTokens and excludes non-GA pending research models", () => {
    const res = recommendWorkloadModels({
      id: "agentic-check",
      providerId: "openai",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 5_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 1_000,
      taskType: "agentic_multi_step",
      qualityRequirement: "good_enough",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    // mistral-large-latest ($0.70/$2.10) has maxOutputTokens === null
    const mistral = res.data.alternatives.find(
      (a) => a.modelId === "mistral-large-latest",
    );
    expect(mistral).toBeDefined();
    expect(mistral?.outputLimitVerified).toBe(false);
    expect(mistral?.recommendationConfidence).toBe("provisional");
    expect(mistral?.limitations).toContain(
      "maximum output token cap is unverified",
    );

    // Preview / pending research qwen/qwen3.8-27b must be excluded
    const qwenRejection = res.data.rejectedCandidateSummary.find(
      (r) => r.modelId === "qwen/qwen3.8-27b",
    );
    expect(qwenRejection).toBeDefined();
    expect(
      res.data.alternatives.some((a) => a.modelId === "qwen/qwen3.8-27b"),
    ).toBe(false);
  });

  it("reflects long-context pricing cliffs in candidate cost ranking and handles equal-price tie-breaking deterministically", () => {
    // Compare 50K input (<=100K) vs 120K input (>100K Haiku cliff) for chat
    // 10,000 req/mo, 1,000 output (10M out)
    const at50k = recommendWorkloadModels({
      id: "cliff-50k",
      providerId: "anthropic",
      modelId: "claude-sonnet-5-5",
      requestsPerMonth: 10_000,
      avgInputTokens: 50_000,
      avgOutputTokens: 1_000,
      taskType: "chat",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    const at120k = recommendWorkloadModels({
      id: "cliff-120k",
      providerId: "anthropic",
      modelId: "claude-sonnet-5-5",
      requestsPerMonth: 10_000,
      avgInputTokens: 120_000,
      avgOutputTokens: 1_000,
      taskType: "chat",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    expect(at50k.ok && at120k.ok).toBe(true);
    if (!at50k.ok || !at120k.ok) return;

    // At 50K input: Haiku 5.5 and GPT-6 Luna both cost 500*$0.10 + 10*$0.50 = $55.00/mo.
    // Both have verified confidence & economy tier; ASCII providerId breaks tie: anthropic < openai.
    expect(at50k.data.alternatives[0]?.modelId).toBe("claude-haiku-5-5");
    expect(at50k.data.alternatives[1]?.modelId).toBe("gpt-6-luna");
    expect(at50k.data.alternatives[0]?.estimatedMonthlyCostPicoUsd).toBe(
      55n * PICO_USD_PER_USD,
    );
    expect(at50k.data.alternatives[1]?.estimatedMonthlyCostPicoUsd).toBe(
      55n * PICO_USD_PER_USD,
    );

    // At 120K input: Haiku crosses 100K cliff ($0.50/$2.50 => $625/mo), while GPT-6 Luna stays <=272K ($125/mo).
    expect(at120k.data.recommendedModel?.modelId).toBe("gpt-6-luna");
    expect(at120k.data.recommendedModel?.estimatedMonthlyCostPicoUsd).toBe(
      125n * PICO_USD_PER_USD,
    );
    expect(at120k.data.recommendedModel?.pricingTierApplied).toBe("standard");
    expect(at120k.data.alternatives.map((a) => a.modelId)).toEqual([
      "gpt-6-luna",
      "mistral-small-latest",
      "openai/gpt-oss-120b",
    ]);
  });

  it("retains the current model when no strictly cheaper eligible alternative exists", () => {
    // Claude Opus 5.5 on summarisation (must_stay_frontier): only Gemini 4 Carbon ($4/$20) matches price -> none cheaper
    const res = recommendWorkloadModels({
      id: "retain-opus",
      providerId: "anthropic",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 2_000,
      avgInputTokens: 10_000,
      avgOutputTokens: 2_000,
      taskType: "summarisation",
      qualityRequirement: "must_stay_frontier",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.recommendedAction).toBe("retain_current");
    expect(res.data.recommendedModel).toBeNull();
    expect(res.data.alternatives).toEqual([]);
    expect(res.data.fewerAlternativesReason).toContain("retaining current model");
  });

  it("explicitly flags when the existing model fails the requested quality tier", () => {
    const res = recommendWorkloadModels({
      id: "quality-mismatch",
      providerId: "openai",
      modelId: "gpt-6-luna",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "must_stay_frontier",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.currentModelTaskTier).toBe("economy");
    expect(res.data.currentModelMeetsQualityRequirement).toBe(false);
    expect(res.data.qualityMismatchWarning).toContain("economy-tier");
    expect(res.data.qualityMismatchWarning).toContain("must_stay_frontier");
    // Never recommends a more expensive model as a cost-saving switch
    expect(res.data.recommendedAction).toBe("retain_current");
    expect(res.data.alternatives).toEqual([]);
  });

  it("aggregates exact BigInt portfolio savings safely and serializes JSON DTOs without BigInt errors", () => {
    const portfolioRes = recommendPortfolioModels([
      {
        id: "w1",
        name: "Primary Code Reviewer",
        providerId: "openai",
        modelId: "gpt-6.3-astra", // $2,800/mo -> Frontier alternative claude-opus-5-5 $1,400/mo (saves $1,400/mo)
        requestsPerMonth: 100_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        taskType: "code_generation",
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixPercent: 0,
        batchEligiblePercent: 0,
      },
      {
        id: "w2",
        name: "Already Optimal Chat",
        providerId: "openai",
        modelId: "gpt-6-luna", // 10M in ($1) + 5M out ($2.50) = $3.50/mo, retained
        requestsPerMonth: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        taskType: "chat",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 0,
        batchEligiblePercent: 0,
      },
    ]);

    expect(portfolioRes.ok).toBe(true);
    if (!portfolioRes.ok) return;

    const p = portfolioRes.data;
    expect(p.totalBaselineMonthlyCostPicoUsd).toBe(usdToPico(2803.5));
    expect(p.totalRecommendedMonthlyCostPicoUsd).toBe(usdToPico(1403.5));
    expect(p.totalMonthlySavingsPicoUsd).toBe(usdToPico(1400));
    expect(p.totalAnnualSavingsPicoUsd).toBe(usdToPico(16800));
    expect(p.totalBaselineMonthlyCostUsd).toBeCloseTo(2803.5, 4);
    expect(p.totalRecommendedMonthlyCostUsd).toBeCloseTo(1403.5, 4);
    expect(p.totalMonthlySavingsUsd).toBeCloseTo(1400, 4);

    // Zero-cost baseline guard never divides by zero or produces NaN
    expect(computeSavingsPercentage(0n, 0n)).toBe(0);
    expect(computeSavingsPercentage(0n, 500n)).toBe(0);
    expect(computeSavingsPercentage(1000n, 0n)).toBe(0);

    // Single and portfolio JSON serialization must convert all BigInt fields to strings
    const singleDto = serializeWorkloadRecommendation(p.workloads[0]!);
    const portfolioDto = serializePortfolioRecommendations(p);

    expect(typeof singleDto.recommendedModel?.monthlySavingsPicoUsd).toBe(
      "string",
    );
    expect(typeof portfolioDto.totalMonthlySavingsPicoUsd).toBe("string");
    expect(portfolioDto.totalMonthlySavingsPicoUsd).toBe(
      usdToPico(1400).toString(),
    );

    const parsed = JSON.parse(JSON.stringify(portfolioDto));
    expect(parsed.totalBaselineMonthlyCostPicoUsd).toBe(
      usdToPico(2803.5).toString(),
    );
    expect(parsed.workloads[1].recommendedAction).toBe("retain_current");
  });

  it("never auto-applies provisional models to the primary plan when only provisional alternatives are cheaper", () => {
    // chat + good_enough on gemini-4-hydrogen ($1.50/$7.50 => $525/mo at 100K req, 1,000 in, 500 out):
    // only mistral-small-latest ($0.15/$0.60 => $45/mo, provisional) is strictly cheaper.
    // Safeguard: primary plan must retain gemini-4-hydrogen ($0 primary savings) while displaying
    // mistral-small-latest in alternatives + provisionalAdditionalMonthlySavingsPicoUsd ($480/mo).
    const res = recommendWorkloadModels({
      id: "provisional-safeguard",
      providerId: "google",
      modelId: "gemini-4-hydrogen",
      requestsPerMonth: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "good_enough",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.recommendedAction).toBe("retain_current");
    expect(res.data.recommendedModel).toBeNull();
    expect(res.data.alternatives).toHaveLength(1);
    expect(res.data.alternatives[0]?.modelId).toBe("mistral-small-latest");
    expect(res.data.alternatives[0]?.recommendationConfidence).toBe(
      "provisional",
    );
    expect(res.data.bestProvisionalAlternative?.modelId).toBe(
      "mistral-small-latest",
    );
    expect(res.data.provisionalAdditionalMonthlySavingsPicoUsd).toBe(
      usdToPico(480),
    );
    expect(res.data.fewerAlternativesReason).toContain(
      "No verified cheaper alternative qualifies",
    );
    expect(res.data.evaluationDisclaimer).toContain(
      "never guarantee identical output quality",
    );

    // Portfolio total must reflect $0 verified primary savings and separate $480 provisional upside
    const portfolio = recommendPortfolioModels([
      {
        id: "provisional-safeguard",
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
    expect(portfolio.ok).toBe(true);
    if (!portfolio.ok) return;
    expect(portfolio.data.totalMonthlySavingsPicoUsd).toBe(0n);
    expect(portfolio.data.totalRecommendedMonthlyCostPicoUsd).toBe(
      usdToPico(525),
    );
    expect(portfolio.data.totalProvisionalAdditionalMonthlySavingsPicoUsd).toBe(
      usdToPico(480),
    );

    const dto = serializePortfolioRecommendations(portfolio.data);
    expect(dto.totalProvisionalAdditionalMonthlySavingsPicoUsd).toBe(
      usdToPico(480).toString(),
    );
  });

  it("keeps MODEL_TIERS.md and src/data/model-tiers.ts 100% consistent", () => {
    const md = readFileSync(
      path.resolve(process.cwd(), "MODEL_TIERS.md"),
      "utf8",
    );
    const sectionMap = new Map<string, TaskType>([
      ["### 1. Chat (`chat`)", "chat"],
      [
        "### 2. Classification & Extraction (`classification_extraction`)",
        "classification_extraction",
      ],
      ["### 3. Summarisation (`summarisation`)", "summarisation"],
      ["### 4. Code Generation (`code_generation`)", "code_generation"],
      ["### 5. RAG / Q&A (`rag_qa`)", "rag_qa"],
      [
        "### 6. Agentic / Multi-Step Workflows (`agentic_multi_step`)",
        "agentic_multi_step",
      ],
    ]);

    const tierNormalize: Record<string, string> = {
      Frontier: "frontier",
      Capable: "capable",
      Economy: "economy",
      "Pending research": "economy",
    };
    const statusNormalize: Record<string, string> = {
      "Evidence-backed": "evidence_backed",
      Provisional: "provisional",
      "Pending research": "pending_research",
    };

    const parsedEntries: {
      taskType: TaskType;
      modelId: string;
      tier: string;
      status: string;
    }[] = [];

    let currentTask: TaskType | null = null;
    for (const rawLine of md.split(/\r?\n/)) {
      const line = rawLine.trim();
      const matchedTask = sectionMap.get(line);
      if (matchedTask) {
        currentTask = matchedTask;
        continue;
      }
      if (line.startsWith("---")) {
        currentTask = null;
        continue;
      }
      if (!currentTask || !line.startsWith("| `")) {
        continue;
      }
      const cols = line
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim());
      if (cols.length < 3) continue;
      const modelId = cols[0]!.replace(/^`|`$/g, "");
      const tier = tierNormalize[cols[1]!];
      const status = statusNormalize[cols[2]!];
      expect(tier, `Unknown tier ${cols[1]} in MODEL_TIERS.md`).toBeDefined();
      expect(status, `Unknown status ${cols[2]} in MODEL_TIERS.md`).toBeDefined();
      parsedEntries.push({
        taskType: currentTask,
        modelId,
        tier: tier!,
        status: status!,
      });
    }

    expect(parsedEntries).toHaveLength(MODEL_TASK_PLACEMENTS.length);
    for (const entry of parsedEntries) {
      const match = MODEL_TASK_PLACEMENTS.find(
        (p) => p.taskType === entry.taskType && p.modelId === entry.modelId,
      );
      expect(
        match,
        `Missing ${entry.modelId} for ${entry.taskType} in src/data/model-tiers.ts`,
      ).toBeDefined();
      expect(match?.tier).toBe(entry.tier);
      expect(match?.evidenceStatus).toBe(entry.status);
    }
  });
});
