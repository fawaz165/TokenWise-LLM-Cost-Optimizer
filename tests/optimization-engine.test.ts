import { describe, expect, it } from "vitest";
import { PICO_USD_PER_USD } from "@/lib/engine/precision";
import {
  optimizePortfolio,
  optimizeWorkload,
  serializePortfolioOptimization,
  serializeWorkloadOptimization,
} from "@/lib/engine/optimization";
import { computeSavingsPercentage } from "@/lib/engine/recommendations";
import { buildCommittedCapacityScenario } from "@/lib/engine/strategies/committed-capacity";
import type { Workload } from "@/types/workload";

function usdToPico(usd: number): bigint {
  return BigInt(Math.round(usd * 1_000_000)) * 1_000_000n;
}

describe("Deterministic Optimization Engine & Strategies (Day 2 Milestone 3)", () => {
  it("calculates verified model downgrade savings while respecting quality requirements", () => {
    // 10,000 req/mo * (1,000 in, 500 out) = 10M in, 5M out
    // gpt-6.3-astra ($8/$40) = $80 + $200 = $280/mo
    // must_stay_frontier -> verified downgrade to claude-opus-5-5 ($4/$20) = $140/mo
    const res = optimizeWorkload({
      id: "downgrade-frontier",
      providerId: "openai",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "code_generation",
      qualityRequirement: "must_stay_frontier",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const d = res.data;
    expect(d.allocationPlan).toBe("model_downgrade");
    expect(d.primaryTargetModelId).toBe("claude-opus-5-5");
    expect(d.baselineMonthlyCostPicoUsd).toBe(usdToPico(280));
    expect(d.optimizedMonthlyCostPicoUsd).toBe(usdToPico(140));
    expect(d.monthlySavingsPicoUsd).toBe(usdToPico(140));
    expect(d.annualSavingsPicoUsd).toBe(usdToPico(1680));
    expect(d.strategyBreakdown.modelDowngradePicoUsd).toBe(usdToPico(140));
    expect(d.appliedStrategies).toHaveLength(1);
    expect(d.appliedStrategies[0]?.strategyId).toBe("model_downgrade");
  });

  it("evaluates non-greedy combinations so retaining current + caching can beat uncached downgrade", () => {
    // chat + good_enough, claude-sonnet-5-5 ($2/$10, minCacheable 512), 100K req, 2,000 in (90% prefix = 1,800), 100 out
    // Baseline: $400 + $100 = $500/mo
    // Downgrade to gemini-4-hydrogen ($1.50/$7.50, minCacheable 4096) cannot cache (1800 < 4096) => $375/mo
    // Retaining claude-sonnet-5-5 + caching (80% hit @ $0.10, 20% write @ $2.50, 200 dynamic @ $2, 100 out @ $10):
    // = $14.40 + $90 + $40 + $100 = $244.40/mo (saves $255.60/mo)
    const res = optimizeWorkload({
      id: "non-greedy-cache-vs-downgrade",
      providerId: "anthropic",
      modelId: "claude-sonnet-5-5",
      requestsPerMonth: 100_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 100,
      taskType: "chat",
      qualityRequirement: "good_enough",
      repeatedPrefixPercent: 90,
      batchEligiblePercent: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const d = res.data;
    expect(d.allocationPlan).toBe("retain_current");
    expect(d.primaryTargetModelId).toBe("claude-sonnet-5-5");
    expect(d.baselineMonthlyCostPicoUsd).toBe(usdToPico(500));
    expect(d.optimizedMonthlyCostPicoUsd).toBe(usdToPico(244.4));
    expect(d.monthlySavingsPicoUsd).toBe(usdToPico(255.6));
    expect(d.strategyBreakdown.modelDowngradePicoUsd).toBe(0n);
    expect(d.strategyBreakdown.promptCachingPicoUsd).toBe(usdToPico(255.6));
  });

  it("excludes provisional recommendations from primary optimized savings while preserving them separately", () => {
    const res = optimizeWorkload({
      id: "provisional-excl",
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

    expect(res.data.allocationPlan).toBe("retain_current");
    expect(res.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(525));
    expect(res.data.monthlySavingsPicoUsd).toBe(0n);
    expect(res.data.provisionalAlternative?.modelId).toBe("mistral-small-latest");
    expect(res.data.provisionalAdditionalMonthlySavingsPicoUsd).toBe(
      usdToPico(480),
    );
  });

  it("enforces minimum cacheable prefix thresholds, 64-token block increments, and Gemini pre-2027-01-12 write rules", () => {
    // 1. Anthropic 512-token boundary (510 fails, 520 passes)
    const belowAnthropic = optimizeWorkload({
      id: "cache-floor-anth-low",
      providerId: "anthropic",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 100,
      taskType: "summarisation",
      qualityRequirement: "must_stay_frontier",
      repeatedPrefixPercent: 51,
      batchEligiblePercent: 0,
    });
    const aboveAnthropic = optimizeWorkload({
      id: "cache-floor-anth-ok",
      providerId: "anthropic",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 100,
      taskType: "summarisation",
      qualityRequirement: "must_stay_frontier",
      repeatedPrefixPercent: 52,
      batchEligiblePercent: 0,
    });
    expect(belowAnthropic.ok && aboveAnthropic.ok).toBe(true);
    if (!belowAnthropic.ok || !aboveAnthropic.ok) return;
    expect(belowAnthropic.data.strategyBreakdown.promptCachingPicoUsd).toBe(0n);
    expect(
      aboveAnthropic.data.strategyBreakdown.promptCachingPicoUsd,
    ).toBeGreaterThan(0n);

    // 2. Gemini 4 (4,096 floor) & pre-2027-01-12 implicit write rule (no 1.25x surcharge)
    // 4,095 fails; 4,096 at 100% prefix & 10,000 req/mo = 40.96M tokens:
    // Baseline: 40.96 * $4 + 0 = $163.84/mo
    // 80% hit ($0.20) + 20% implicit miss ($4.00, NOT $5.00): 40.96 * (0.8*0.2 + 0.2*4) = 40.96 * 0.96 = $39.3216/mo
    const belowGemini = optimizeWorkload(
      {
        id: "gem-floor-low",
        providerId: "google",
        modelId: "gemini-4-carbon",
        requestsPerMonth: 10_000,
        avgInputTokens: 4_095,
        avgOutputTokens: 0,
        taskType: "summarisation",
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixPercent: 100,
        batchEligiblePercent: 0,
      },
      { allowModelDowngrade: false, allowMultiTierRouting: false },
    );
    const exactGemini = optimizeWorkload(
      {
        id: "gem-floor-ok",
        providerId: "google",
        modelId: "gemini-4-carbon",
        requestsPerMonth: 10_000,
        avgInputTokens: 4_096,
        avgOutputTokens: 0,
        taskType: "summarisation",
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixPercent: 100,
        batchEligiblePercent: 0,
      },
      { allowModelDowngrade: false, allowMultiTierRouting: false },
    );
    expect(belowGemini.ok && exactGemini.ok).toBe(true);
    if (!belowGemini.ok || !exactGemini.ok) return;
    expect(belowGemini.data.strategyBreakdown.promptCachingPicoUsd).toBe(0n);
    expect(exactGemini.data.optimizedMonthlyCostPicoUsd).toBe(
      usdToPico(39.3216),
    );

    // 3. Mistral Large 4 (64-token blocks): 100 in * 90% = 90 tokens -> quantized to 64 tokens
    // 10,000 req/mo => 0.64M cacheable prefix + 0.36M dynamic
    // Baseline ($0.70/1M): $0.70/mo. Cached: 0.64 * (0.8*0.07 + 0.2*0.70) + 0.36*0.70 = 0.64*0.196 + 0.252 = 0.12544 + 0.252 = $0.37744/mo
    const mistralBlock = optimizeWorkload(
      {
        id: "mistral-64-blocks",
        providerId: "mistral",
        modelId: "mistral-large-latest",
        requestsPerMonth: 10_000,
        avgInputTokens: 100,
        avgOutputTokens: 0,
        taskType: "code_generation",
        qualityRequirement: "good_enough",
        repeatedPrefixPercent: 90,
        batchEligiblePercent: 0,
      },
      { allowModelDowngrade: false, allowMultiTierRouting: false },
    );
    expect(mistralBlock.ok).toBe(true);
    if (!mistralBlock.ok) return;
    expect(mistralBlock.data.optimizedMonthlyCostPicoUsd).toBe(
      usdToPico(0.37744),
    );
  });

  it("distinguishes repeated prefix % from cache-hit %, blocks negative write/storage cases, and rejects unsupported caching", () => {
    // GPT-6 Luna: 10,000 req/mo * 2,000 in (100% prefix), 0 out => baseline $2.00/mo
    // 80% cache hit => 16M*$0.01 + 4M*$0.125 = $0.16 + $0.50 = $0.66/mo ($1.34 savings)
    const hit80 = optimizeWorkload(
      {
        id: "hit-rate-80",
        providerId: "openai",
        modelId: "gpt-6-luna",
        requestsPerMonth: 10_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 0,
        taskType: "chat",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 100,
        batchEligiblePercent: 0,
      },
      { cacheHitRatePercent: 80 },
    );
    // 10% hit rate => 2M*$0.01 + 18M*$0.125 = $2.27 > $2.00 -> rejected!
    const hit10 = optimizeWorkload(
      {
        id: "hit-rate-10",
        providerId: "openai",
        modelId: "gpt-6-luna",
        requestsPerMonth: 10_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 0,
        taskType: "chat",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 100,
        batchEligiblePercent: 0,
      },
      { cacheHitRatePercent: 10 },
    );
    expect(hit80.ok && hit10.ok).toBe(true);
    if (!hit80.ok || !hit10.ok) return;
    expect(hit80.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(0.66));
    expect(hit10.data.strategyBreakdown.promptCachingPicoUsd).toBe(0n);
    expect(hit10.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(2));

    // Gemini 3.5 Flash-Lite explicit cache storage ($1.00/1M/hr * 720h):
    // Storage for 2,000-token prefix = 0.002M * $1.00 * 720 = $1.44/mo
    // Low volume (1,000 req/mo -> read savings $0.432 < $1.44) => rejected!
    // High volume (100,000 req/mo -> baseline $60.00; cache = 160M*$0.03 + 40M*$0.30 + $1.44 = $4.80 + $12.00 + $1.44 = $18.24/mo) => saves $41.76/mo!
    const flashLowVol = optimizeWorkload(
      {
        id: "flash-storage-low",
        providerId: "google",
        modelId: "gemini-3.5-flash-lite",
        requestsPerMonth: 1_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 0,
        taskType: "summarisation",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 100,
        batchEligiblePercent: 0,
      },
      { allowModelDowngrade: false, allowMultiTierRouting: false },
    );
    const flashHighVol = optimizeWorkload(
      {
        id: "flash-storage-high",
        providerId: "google",
        modelId: "gemini-3.5-flash-lite",
        requestsPerMonth: 100_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 0,
        taskType: "summarisation",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 100,
        batchEligiblePercent: 0,
      },
      { allowModelDowngrade: false, allowMultiTierRouting: false },
    );
    expect(flashLowVol.ok && flashHighVol.ok).toBe(true);
    if (!flashLowVol.ok || !flashHighVol.ok) return;
    expect(flashLowVol.data.strategyBreakdown.promptCachingPicoUsd).toBe(0n);
    expect(flashHighVol.data.optimizedMonthlyCostPicoUsd).toBe(
      usdToPico(18.24),
    );
    expect(flashHighVol.data.strategyBreakdown.promptCachingPicoUsd).toBe(
      usdToPico(41.76),
    );

    // Unsupported/unverified caching on ministral-8b-latest
    const unsupCache = optimizeWorkload(
      {
        id: "mistral-8b-nocache",
        providerId: "mistral",
        modelId: "ministral-8b-latest",
        requestsPerMonth: 10_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 500,
        taskType: "classification_extraction",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 80,
        batchEligiblePercent: 0,
      },
      { allowModelDowngrade: false, allowMultiTierRouting: false },
    );
    expect(unsupCache.ok).toBe(true);
    if (!unsupCache.ok) return;
    expect(unsupCache.data.strategyBreakdown.promptCachingPicoUsd).toBe(0n);
    expect(
      unsupCache.data.rejectedStrategies.some(
        (r) => r.strategyId === "prompt_caching",
      ),
    ).toBe(true);
  });

  it("applies batch pricing strictly to 0%, partial, and 100% batchable shares and models DeepSeek off-peak UTC separately", () => {
    const mkLuna = (batchPct: number): Workload => ({
      id: `batch-${batchPct}`,
      providerId: "openai",
      modelId: "gpt-6-luna",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: batchPct,
    });

    const b0 = optimizeWorkload(mkLuna(0));
    const b30 = optimizeWorkload(mkLuna(30));
    const b100 = optimizeWorkload(mkLuna(100));
    expect(b0.ok && b30.ok && b100.ok).toBe(true);
    if (!b0.ok || !b30.ok || !b100.ok) return;

    expect(b0.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(3.5));
    expect(b0.data.strategyBreakdown.batchProcessingPicoUsd).toBe(0n);
    // 30% * 50% off $3.50 = $0.525 savings ($2.975 cost)
    expect(b30.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(2.975));
    expect(b30.data.strategyBreakdown.batchProcessingPicoUsd).toBe(
      usdToPico(0.525),
    );
    expect(b100.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(1.75));
    expect(b100.data.strategyBreakdown.batchProcessingPicoUsd).toBe(
      usdToPico(1.75),
    );

    // DeepSeek V4 Pro (no Batch API, instead off-peak UTC on conservative 50% share of 80% batchable = 40%):
    // 10,000 req/mo * (1,000 in, 500 out) @ Peak ($1.32/$3.96) = $13.20 + $19.80 = $33.00/mo
    // 40% off-peak saves 50% => saves 20% = $6.60/mo => $26.40/mo
    const ds = optimizeWorkload({
      id: "deepseek-offpeak-test",
      providerId: "deepseek",
      modelId: "deepseek-v4-pro",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "summarisation",
      qualityRequirement: "good_enough",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 80,
    });
    expect(ds.ok).toBe(true);
    if (!ds.ok) return;
    expect(ds.data.strategyBreakdown.batchProcessingPicoUsd).toBe(0n);
    expect(ds.data.strategyBreakdown.deepseekOffPeakPicoUsd).toBe(
      usdToPico(6.6),
    );
    expect(ds.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(26.4));
    expect(
      ds.data.rejectedStrategies.some((r) => r.strategyId === "batch_processing"),
    ).toBe(true);
  });

  it("handles multi-tier routing, downgrade vs routing competition, quality protection, and invalid routing options", () => {
    const baseWorkload: Workload = {
      id: "route-test",
      providerId: "openai",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "good_enough",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    };

    // With full downgrade allowed: full downgrade ($525) beats 40% routing ($1,890)
    const competeRes = optimizeWorkload(baseWorkload);
    expect(competeRes.ok).toBe(true);
    if (!competeRes.ok) return;
    expect(competeRes.data.allocationPlan).toBe("model_downgrade");
    expect(competeRes.data.routingScenario.eligible).toBe(true);
    expect(competeRes.data.routingScenario.selectedAsPrimaryPlan).toBe(false);
    expect(competeRes.data.routingScenario.fullOptimizedCostPicoUsd).toBe(
      usdToPico(1890),
    );
    expect(
      competeRes.data.routingScenario.productionClassifierImplemented,
    ).toBe(false);

    // With full downgrade disabled: multi-tier routing saves $910/mo ($2,800 -> $1,890)
    const routeOnlyRes = optimizeWorkload(baseWorkload, {
      allowModelDowngrade: false,
      easyRequestPercent: 40,
    });
    expect(routeOnlyRes.ok).toBe(true);
    if (!routeOnlyRes.ok) return;
    expect(routeOnlyRes.data.allocationPlan).toBe("multi_tier_routing");
    expect(routeOnlyRes.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(1890));
    expect(routeOnlyRes.data.strategyBreakdown.multiTierRoutingPicoUsd).toBe(
      usdToPico(910),
    );
    expect(routeOnlyRes.data.trafficSegments).toHaveLength(2);
    const totalSegReqs = routeOnlyRes.data.trafficSegments.reduce(
      (sum, s) => sum + s.requestCount,
      0n,
    );
    expect(totalSegReqs).toBe(100_000n);

    // must_stay_frontier prevents routing to smaller models
    const frontierRes = optimizeWorkload({
      ...baseWorkload,
      qualityRequirement: "must_stay_frontier",
    });
    expect(frontierRes.ok).toBe(true);
    if (!frontierRes.ok) return;
    expect(frontierRes.data.routingScenario.eligible).toBe(false);
    expect(frontierRes.data.routingScenario.reason).toContain(
      "must_stay_frontier",
    );

    // Invalid easyRequestPercent rejected cleanly
    const badOpt = optimizeWorkload(baseWorkload, { easyRequestPercent: 120 });
    expect(badOpt.ok).toBe(false);
    const badOptNan = optimizeWorkload(baseWorkload, {
      easyRequestPercent: Number.NaN,
    });
    expect(badOptNan.ok).toBe(false);
  });

  it("applies compatible stacking (Anthropic) vs strict non-stacking (Groq batch vs overlapping cache+batch)", () => {
    // 1. Anthropic Claude Opus 5.5 (batchStacksWithCache: true) on summarisation must_stay_frontier:
    // 10,000 req * (2,000 in [50% prefix = 1,000], 500 out), 100% batch, 80% cache hit
    // Baseline: $80 + $100 = $180/mo
    // After 100% Batch: $90/mo (batchSavings = $90)
    // After stacked Batch+Cache (8M hits @ $0.10 = $0.80, 2M writes @ $2.50 = $5.00, 10M dyn @ $2 = $20, 5M out @ $10 = $50 => $75.80)
    // cacheSavings = $90 - $75.80 = $14.20; total = $75.80/mo ($104.20 saved)
    const anthStacked = optimizeWorkload({
      id: "anth-stacked",
      providerId: "anthropic",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 10_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      taskType: "summarisation",
      qualityRequirement: "must_stay_frontier",
      repeatedPrefixPercent: 50,
      batchEligiblePercent: 100,
    });
    expect(anthStacked.ok).toBe(true);
    if (!anthStacked.ok) return;
    expect(anthStacked.data.baselineMonthlyCostPicoUsd).toBe(usdToPico(180));
    expect(anthStacked.data.strategyBreakdown.batchProcessingPicoUsd).toBe(
      usdToPico(90),
    );
    expect(anthStacked.data.strategyBreakdown.promptCachingPicoUsd).toBe(
      usdToPico(14.2),
    );
    expect(anthStacked.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(75.8));

    // 2. Groq GPT-OSS 120B (batchStacksWithCache: false) with 100% batch + 50% prefix:
    // Baseline: 20M * $0.33 + 5M * $0.71 = $6.60 + $3.55 = $10.15/mo
    // 100% Batch => $5.075/mo, Cache MUST contribute $0.00 (cannot stack on batch!)
    const groqFullBatch = optimizeWorkload(
      {
        id: "groq-nonstack-100",
        providerId: "groq",
        modelId: "openai/gpt-oss-120b",
        requestsPerMonth: 10_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 500,
        taskType: "rag_qa",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 50,
        batchEligiblePercent: 100,
      },
      { allowModelDowngrade: false, allowMultiTierRouting: false },
    );
    expect(groqFullBatch.ok).toBe(true);
    if (!groqFullBatch.ok) return;
    expect(groqFullBatch.data.baselineMonthlyCostPicoUsd).toBe(usdToPico(10.15));
    expect(groqFullBatch.data.strategyBreakdown.batchProcessingPicoUsd).toBe(
      usdToPico(5.075),
    );
    expect(groqFullBatch.data.strategyBreakdown.promptCachingPicoUsd).toBe(0n);
    expect(groqFullBatch.data.optimizedMonthlyCostPicoUsd).toBe(
      usdToPico(5.075),
    );

    // 3. Groq overlapping 60% batch + 50% prefix (80% hit):
    // 6,000 batch requests get Batch ONLY ($3.045 saved, $3.045 cost)
    // 4,000 realtime requests get Cache ONLY: 3.2M*$0.17 + 0.8M*$0.33 + 4M*$0.33 + 2M*$0.71 = $0.544 + $0.264 + $1.32 + $1.42 = $3.548 (saves $4.06 - $3.548 = $0.512)
    const groqOverlap = optimizeWorkload(
      {
        id: "groq-nonstack-overlap",
        providerId: "groq",
        modelId: "openai/gpt-oss-120b",
        requestsPerMonth: 10_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 500,
        taskType: "rag_qa",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 50,
        batchEligiblePercent: 60,
      },
      { allowModelDowngrade: false, allowMultiTierRouting: false },
    );
    expect(groqOverlap.ok).toBe(true);
    if (!groqOverlap.ok) return;
    expect(groqOverlap.data.strategyBreakdown.batchProcessingPicoUsd).toBe(
      usdToPico(3.045),
    );
    expect(groqOverlap.data.strategyBreakdown.promptCachingPicoUsd).toBe(
      usdToPico(0.512),
    );
    expect(groqOverlap.data.optimizedMonthlyCostPicoUsd).toBe(
      usdToPico(6.593),
    );
    const seg = groqOverlap.data.trafficSegments[0]!;
    expect(seg.batchOrOffPeakRequests + seg.realtimeRequests).toBe(10_000n);
    expect(seg.cacheAppliedToBatchOrOffPeak).toBe(false);
    expect(seg.cacheAppliedToRealtime).toBe(true);
  });

  it("computes separate 20% Meterline committed-capacity scenario and handles zero-cost & no-savings cases safely", () => {
    // No-savings case: gpt-6-luna on chat cheapest_that_works with 0% prefix, 0% batch
    const noSavings = optimizeWorkload({
      id: "no-savings",
      providerId: "openai",
      modelId: "gpt-6-luna",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 0,
    });
    expect(noSavings.ok).toBe(true);
    if (!noSavings.ok) return;
    expect(noSavings.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(3.5));
    expect(noSavings.data.monthlySavingsPicoUsd).toBe(0n);
    expect(noSavings.data.committedCapacityScenario.discountRatePercent).toBe(20);
    expect(
      noSavings.data.committedCapacityScenario.isCommercialProviderOffer,
    ).toBe(false);
    expect(
      noSavings.data.committedCapacityScenario.stacksWithOtherDiscounts,
    ).toBe(false);
    // 20% of $3.50 = $0.70/mo discount => $2.80/mo committed cost
    expect(noSavings.data.committedCapacityScenario.monthlyDiscountPicoUsd).toBe(
      usdToPico(0.7),
    );
    expect(
      noSavings.data.committedCapacityScenario.monthlyCommittedCostPicoUsd,
    ).toBe(usdToPico(2.8));
    expect(
      noSavings.data.committedCapacityScenario.beatsPrimaryOptimizedPlan,
    ).toBe(true);

    // Zero-cost baseline guard for committed capacity + percentage helper
    const zeroCommitted = buildCommittedCapacityScenario({
      eligibleListPriceMonthlyPicoUsd: 0n,
      primaryOptimizedMonthlyPicoUsd: 0n,
    });
    expect(zeroCommitted.monthlyDiscountPicoUsd).toBe(0n);
    expect(zeroCommitted.monthlyCommittedCostPicoUsd).toBe(0n);
    expect(zeroCommitted.beatsPrimaryOptimizedPlan).toBe(false);
    expect(computeSavingsPercentage(0n, 0n)).toBe(0);
  });

  it("aggregates multi-workload optimization, preserves BigInt precision at extreme scale, enforces invariants, and serializes JSON cleanly", () => {
    const workloads: Workload[] = [
      {
        id: "w-astra-batch",
        name: "Nightly Code Reviewer",
        providerId: "openai",
        modelId: "gpt-6.3-astra",
        requestsPerMonth: 50_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 500,
        taskType: "code_generation",
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixPercent: 50,
        batchEligiblePercent: 100,
      },
      {
        id: "w-deepseek-digest",
        name: "Morning Digest",
        providerId: "deepseek",
        modelId: "deepseek-v4-pro",
        requestsPerMonth: 20_000,
        avgInputTokens: 3_000,
        avgOutputTokens: 400,
        taskType: "summarisation",
        qualityRequirement: "good_enough",
        repeatedPrefixPercent: 40,
        batchEligiblePercent: 80,
      },
      {
        id: "w-groq-rag",
        name: "Helpdesk RAG",
        providerId: "groq",
        modelId: "openai/gpt-oss-120b",
        requestsPerMonth: 100_000,
        avgInputTokens: 1_500,
        avgOutputTokens: 300,
        taskType: "rag_qa",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPercent: 60,
        batchEligiblePercent: 50,
      },
    ];

    const portfolio = optimizePortfolio(workloads);
    expect(portfolio.ok).toBe(true);
    if (!portfolio.ok) return;

    const p = portfolio.data;

    // Verify mathematical invariants on EVERY workload and portfolio aggregate
    for (const w of p.workloads) {
      expect(w.optimizedMonthlyCostPicoUsd).toBeGreaterThanOrEqual(0n);
      expect(w.optimizedMonthlyCostPicoUsd).toBeLessThanOrEqual(
        w.baselineMonthlyCostPicoUsd,
      );
      expect(w.monthlySavingsPicoUsd).toBe(
        w.baselineMonthlyCostPicoUsd - w.optimizedMonthlyCostPicoUsd,
      );
      expect(w.annualSavingsPicoUsd).toBe(w.monthlySavingsPicoUsd * 12n);

      const b = w.strategyBreakdown;
      expect(b.modelDowngradePicoUsd).toBeGreaterThanOrEqual(0n);
      expect(b.multiTierRoutingPicoUsd).toBeGreaterThanOrEqual(0n);
      expect(b.promptCachingPicoUsd).toBeGreaterThanOrEqual(0n);
      expect(b.batchProcessingPicoUsd).toBeGreaterThanOrEqual(0n);
      expect(b.deepseekOffPeakPicoUsd).toBeGreaterThanOrEqual(0n);

      // Cannot count both downgrade and routing simultaneously
      expect(
        b.modelDowngradePicoUsd > 0n && b.multiTierRoutingPicoUsd > 0n,
      ).toBe(false);

      // Exact telescoping reconciliation invariant
      const breakdownSum =
        b.modelDowngradePicoUsd +
        b.multiTierRoutingPicoUsd +
        b.promptCachingPicoUsd +
        b.batchProcessingPicoUsd +
        b.deepseekOffPeakPicoUsd;
      expect(breakdownSum).toBe(w.monthlySavingsPicoUsd);

      // Traffic segment reconciliation invariant
      const segReqs = w.trafficSegments.reduce(
        (acc, seg) => acc + seg.requestCount,
        0n,
      );
      expect(segReqs).toBe(w.totalRequests);
      for (const seg of w.trafficSegments) {
        expect(seg.batchOrOffPeakRequests + seg.realtimeRequests).toBe(
          seg.requestCount,
        );
      }
    }

    const pSum =
      p.strategyBreakdown.modelDowngradePicoUsd +
      p.strategyBreakdown.multiTierRoutingPicoUsd +
      p.strategyBreakdown.promptCachingPicoUsd +
      p.strategyBreakdown.batchProcessingPicoUsd +
      p.strategyBreakdown.deepseekOffPeakPicoUsd;
    expect(pSum).toBe(p.monthlySavingsPicoUsd);
    expect(p.monthlySavingsPicoUsd).toBe(
      p.baselineMonthlyCostPicoUsd - p.optimizedMonthlyCostPicoUsd,
    );
    expect(p.annualSavingsPicoUsd).toBe(p.monthlySavingsPicoUsd * 12n);

    // JSON-safe serialization roundtrip
    const singleDto = serializeWorkloadOptimization(p.workloads[0]!);
    const portfolioDto = serializePortfolioOptimization(p);
    expect(typeof singleDto.monthlySavingsPicoUsd).toBe("string");
    expect(typeof portfolioDto.monthlySavingsPicoUsd).toBe("string");
    const roundtripped = JSON.parse(JSON.stringify(portfolioDto));
    expect(roundtripped.monthlySavingsPicoUsd).toBe(
      p.monthlySavingsPicoUsd.toString(),
    );

    // Extreme volume BigInt precision test (1B req * 10,000 in tokens = 10^13 tokens > MAX_SAFE_INTEGER)
    const huge = optimizeWorkload({
      id: "huge-scale",
      providerId: "openai",
      modelId: "gpt-6-luna",
      requestsPerMonth: 1_000_000_000,
      avgInputTokens: 10_000,
      avgOutputTokens: 1_000,
      taskType: "chat",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 50,
      batchEligiblePercent: 100,
    });
    expect(huge.ok).toBe(true);
    if (!huge.ok) return;
    // Baseline: 10,000B in ($0.10/1M = $1,000,000) + 1,000B out ($0.50/1M = $500,000) = $1,500,000/mo
    expect(huge.data.baselineMonthlyCostPicoUsd).toBe(
      1_500_000n * PICO_USD_PER_USD,
    );
    expect(
      huge.data.strategyBreakdown.batchProcessingPicoUsd +
        huge.data.strategyBreakdown.promptCachingPicoUsd,
    ).toBe(huge.data.monthlySavingsPicoUsd);
  });

  it("evaluates verified candidates whose uncached cost is >= baseline when caching or batching makes them cheaper", () => {
    // 1. Equal uncached cost ($3.50), but 800-token prefix activates Haiku (512 floor) while Luna (1,024 floor) cannot cache:
    const haikuUnlock = optimizeWorkload({
      id: "luna-to-haiku-cache-unlock",
      providerId: "openai",
      modelId: "gpt-6-luna",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPercent: 80,
      batchEligiblePercent: 0,
    });
    expect(haikuUnlock.ok).toBe(true);
    if (!haikuUnlock.ok) return;
    expect(haikuUnlock.data.allocationPlan).toBe("model_downgrade");
    expect(haikuUnlock.data.primaryTargetModelId).toBe("claude-haiku-5-5");
    expect(haikuUnlock.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(2.964));
    expect(haikuUnlock.data.strategyBreakdown.modelDowngradePicoUsd).toBe(0n);
    expect(haikuUnlock.data.strategyBreakdown.promptCachingPicoUsd).toBe(
      usdToPico(0.536),
    );

    // 2. Higher uncached list cost (Gemini 4 Hydrogen $157.50 vs DeepSeek V4 Pro $135.96),
    // yet 100% Batch API ($78.75) beats DeepSeek off-peak ($101.97) cleanly with non-negative attribution:
    const batchUnlock = optimizeWorkload({
      id: "deepseek-to-hydrogen-batch-unlock",
      providerId: "deepseek",
      modelId: "deepseek-v4-pro",
      requestsPerMonth: 10_000,
      avgInputTokens: 10_000,
      avgOutputTokens: 100,
      taskType: "summarisation",
      qualityRequirement: "good_enough",
      repeatedPrefixPercent: 0,
      batchEligiblePercent: 100,
    });
    expect(batchUnlock.ok).toBe(true);
    if (!batchUnlock.ok) return;
    expect(batchUnlock.data.allocationPlan).toBe("model_downgrade");
    expect(batchUnlock.data.primaryTargetModelId).toBe("gemini-4-hydrogen");
    expect(batchUnlock.data.baselineMonthlyCostPicoUsd).toBe(
      usdToPico(135.96),
    );
    expect(batchUnlock.data.optimizedMonthlyCostPicoUsd).toBe(usdToPico(78.75));
    expect(batchUnlock.data.strategyBreakdown.modelDowngradePicoUsd).toBe(0n);
    expect(batchUnlock.data.strategyBreakdown.batchProcessingPicoUsd).toBe(
      usdToPico(57.21),
    );
    expect(batchUnlock.data.strategyBreakdown.batchProcessingPicoUsd).toBe(
      batchUnlock.data.monthlySavingsPicoUsd,
    );
  });

  it("validates optimization option bounds, labels unverified cache floors as assumptions, and contains zero BigInts after serialization", () => {
    const validBase: Workload = {
      id: "audit-options",
      providerId: "deepseek",
      modelId: "deepseek-v4-pro",
      requestsPerMonth: 10_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      taskType: "summarisation",
      qualityRequirement: "good_enough",
      repeatedPrefixPercent: 50,
      batchEligiblePercent: 80,
    };

    // Invalid option percentages & storage hours rejected
    expect(optimizeWorkload(validBase, { cacheHitRatePercent: -1 }).ok).toBe(
      false,
    );
    expect(optimizeWorkload(validBase, { cacheHitRatePercent: 101 }).ok).toBe(
      false,
    );
    expect(
      optimizeWorkload(validBase, { deepseekOffPeakSharePercent: 150 }).ok,
    ).toBe(false);
    expect(
      optimizeWorkload(validBase, { cacheStorageHoursPerMonth: 800 }).ok,
    ).toBe(false);
    expect(
      optimizeWorkload(validBase, { cacheStorageHoursPerMonth: 12.5 }).ok,
    ).toBe(false);

    // Configurable off-peak share & unverified floor assumption disclosure
    const customDs = optimizeWorkload(validBase, {
      deepseekOffPeakSharePercent: 100,
      cacheHitRatePercent: 90,
      allowModelDowngrade: false,
      allowMultiTierRouting: false,
    });
    expect(customDs.ok).toBe(true);
    if (!customDs.ok) return;
    expect(
      customDs.data.assumptions.some((a) =>
        a.includes("conservative assumption"),
      ),
    ).toBe(true);
    expect(
      customDs.data.assumptions.some((a) =>
        a.includes("100% of batchable traffic"),
      ),
    ).toBe(true);

    // Recursive zero-BigInt check on serialized portfolio output
    const portfolioRes = optimizePortfolio([validBase]);
    expect(portfolioRes.ok).toBe(true);
    if (!portfolioRes.ok) return;
    const dto = serializePortfolioOptimization(portfolioRes.data);

    const assertNoBigInt = (node: unknown, keyPath = "root") => {
      expect(typeof node, `Found BigInt at ${keyPath}`).not.toBe("bigint");
      if (Array.isArray(node)) {
        node.forEach((item, idx) =>
          assertNoBigInt(item, `${keyPath}[${idx}]`),
        );
      } else if (node !== null && typeof node === "object") {
        for (const [k, v] of Object.entries(node)) {
          assertNoBigInt(v, `${keyPath}.${k}`);
        }
      }
    };
    assertNoBigInt(dto);
    expect(() => JSON.stringify(dto)).not.toThrow();
  });
});
