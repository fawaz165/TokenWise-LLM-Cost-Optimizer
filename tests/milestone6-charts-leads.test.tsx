import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MeterlineCtaCard } from "@/components/calculator/MeterlineCtaCard";
import { SavingsCharts } from "@/components/calculator/SavingsCharts";
import {
  buildStrategySavingsChartData,
  buildWorkloadCostChartData,
  computeUsdAxisTicks,
  formatUsdAxisTick,
} from "@/lib/engine/chart-data";
import { runCalculatorAnalysis } from "@/lib/engine/calculator-runner";
import { handleLeadCaptureRequest } from "@/lib/security/lead-store";
import { createInMemorySecurityStoreForTests } from "@/lib/security/security-store";
import { EXAMPLE_WORKLOADS } from "@/lib/utils/workloads";
import { LeadCaptureSchema } from "@/lib/validation/lead";

const TEST_SECURITY_CONFIG = {
  intakeEnabled: false,
  supabaseUrl: "https://example.supabase.co",
  supabaseServiceRoleKey: "service-role-test-key-never-real",
  ipHashSecret: "hmac-secret-test-value-at-least-16-chars",
  rateLimitRequests: 5,
  rateLimitWindowSeconds: 60,
  dailyBudgetUsd: 5,
  maxBodyBytes: 16_384,
  dbTimeoutMs: 5_000,
};

function makeLeadRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("Milestone 6 — Savings Visualizations, Meterline CTA & Lead Capture", () => {
  it("transforms PortfolioOptimizationResult accurately into chart series without duplicating cost math", () => {
    const analysis = runCalculatorAnalysis([...EXAMPLE_WORKLOADS]);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;

    const opt = analysis.data.optimization;
    const workloadSeries = buildWorkloadCostChartData(opt);
    expect(workloadSeries).toHaveLength(2);
    expect(workloadSeries[0]?.currentMonthlyUsd).toBeGreaterThan(
      workloadSeries[0]!.optimizedMonthlyUsd,
    );
    expect(workloadSeries[0]?.annualSavingsUsd).toBeCloseTo(
      workloadSeries[0]!.savingsMonthlyUsd * 12,
      1,
    );

    const strategySeries = buildStrategySavingsChartData(opt);
    expect(strategySeries).toHaveLength(5);
    const sumStrategy = strategySeries.reduce(
      (acc, p) => acc + p.monthlySavingsUsd,
      0,
    );
    expect(sumStrategy).toBeCloseTo(opt.monthlySavingsUsd, 1);
  });

  it("renders SavingsCharts and MeterlineCtaCard cleanly with accessible labels and zero-savings fallback", () => {
    const analysis = runCalculatorAnalysis([...EXAMPLE_WORKLOADS]);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;

    const chartsHtml = renderToStaticMarkup(
      <SavingsCharts result={analysis.data.optimization} />,
    );
    expect(chartsHtml).toContain("Current vs. optimized monthly spend");
    expect(chartsHtml).toContain("Monthly savings by strategy");

    const zeroSavingsHtml = renderToStaticMarkup(
      <SavingsCharts
        result={{
          ...analysis.data.optimization,
          strategyBreakdown: {
            ...analysis.data.optimization.strategyBreakdown,
            modelDowngradePicoUsd: 0n,
            multiTierRoutingPicoUsd: 0n,
            promptCachingPicoUsd: 0n,
            batchProcessingPicoUsd: 0n,
            deepseekOffPeakPicoUsd: 0n,
          },
        }}
      />,
    );
    expect(zeroSavingsHtml).toContain("No incremental strategy savings apply");

    const ctaHtml = renderToStaticMarkup(
      <MeterlineCtaCard result={analysis.data.optimization} />,
    );
    expect(ctaHtml).toContain("Meterline Advisory");
    expect(ctaHtml).toContain("Request Meterline review");
    expect(ctaHtml).toContain("meterline-lead-email");
    expect(ctaHtml).toContain("No raw prompts are attached");
  });

  it("validates LeadCaptureSchema strictly and rejects malformed emails, oversized fields, and negative savings", () => {
    expect(
      LeadCaptureSchema.safeParse({
        email: "founder@example.com",
        company: "Meterline Demo",
        marketingConsent: true,
        workloadCount: 2,
        estimatedMonthlySavingsUsd: 1200.5,
      }).success,
    ).toBe(true);

    expect(
      LeadCaptureSchema.safeParse({
        email: "not-an-email",
        marketingConsent: true,
        workloadCount: 1,
        estimatedMonthlySavingsUsd: 0,
      }).success,
    ).toBe(false);

    expect(
      LeadCaptureSchema.safeParse({
        email: "founder@example.com",
        company: "a".repeat(101),
        marketingConsent: true,
        workloadCount: 1,
        estimatedMonthlySavingsUsd: 100,
      }).success,
    ).toBe(false);

    expect(
      LeadCaptureSchema.safeParse({
        email: "founder@example.com",
        marketingConsent: false,
        workloadCount: 1,
        estimatedMonthlySavingsUsd: -5,
      }).success,
    ).toBe(false);
  });

  it("enforces bounded body size, validation, persistent rate limiting, fail-closed 503, and 201 persistence in POST /api/leads", async () => {
    const rateStore = createInMemorySecurityStoreForTests();
    const savedEmails: string[] = [];
    const leadStore = {
      async recordLead(input: { email: string }) {
        savedEmails.push(input.email);
        return { leadId: "lead-uuid-123" };
      },
    };

    // Oversized body -> 413
    const huge = await handleLeadCaptureRequest(
      makeLeadRequest({ email: "a@b.com", company: "x".repeat(9_000) }),
      { securityConfig: TEST_SECURITY_CONFIG, rateLimitStore: rateStore, leadStore },
    );
    expect(huge.status).toBe(413);

    // Invalid input -> 400
    const bad = await handleLeadCaptureRequest(
      makeLeadRequest({
        email: "invalid",
        marketingConsent: true,
        workloadCount: 1,
        estimatedMonthlySavingsUsd: 0,
      }),
      { securityConfig: TEST_SECURITY_CONFIG, rateLimitStore: rateStore, leadStore },
    );
    expect(bad.status).toBe(400);

    // Valid requests up to rate limit (5) succeed with 201
    for (let i = 0; i < 5; i++) {
      const ok = await handleLeadCaptureRequest(
        makeLeadRequest(
          {
            email: `user${i}@example.com`,
            marketingConsent: true,
            workloadCount: 2,
            estimatedMonthlySavingsUsd: 500,
          },
          { "x-vercel-forwarded-for": "198.51.100.42" },
        ),
        {
          env: { VERCEL: "1" },
          securityConfig: TEST_SECURITY_CONFIG,
          rateLimitStore: rateStore,
          leadStore,
        },
      );
      expect(ok.status).toBe(201);
    }
    expect(savedEmails).toHaveLength(5);

    // 6th request -> 429 RATE_LIMITED with Retry-After
    const blocked = await handleLeadCaptureRequest(
      makeLeadRequest(
        {
          email: "extra@example.com",
          marketingConsent: true,
          workloadCount: 2,
          estimatedMonthlySavingsUsd: 500,
        },
        { "x-vercel-forwarded-for": "198.51.100.42" },
      ),
      {
        env: { VERCEL: "1" },
        securityConfig: TEST_SECURITY_CONFIG,
        rateLimitStore: rateStore,
        leadStore,
      },
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);

    // Database error -> fail closed 503
    const failClosed = await handleLeadCaptureRequest(
      makeLeadRequest(
        {
          email: "fail@example.com",
          marketingConsent: false,
          workloadCount: 1,
          estimatedMonthlySavingsUsd: 0,
        },
        { "x-vercel-forwarded-for": "198.51.100.99" },
      ),
      {
        env: { VERCEL: "1" },
        securityConfig: TEST_SECURITY_CONFIG,
        rateLimitStore: rateStore,
        leadStore: {
          async recordLead() {
            throw new Error("DB down");
          },
        },
      },
    );
    expect(failClosed.status).toBe(503);
  });

  it("formats USD chart axis ticks without duplicate rounded labels across $2k, $2M, and sub-dollar ranges", () => {
    // Regression: $1.8k vs $2.4k (and $1.65k vs $2.2k) previously both rounded to "$2k".
    const twoKSeries = [1_500, 1_800, 2_000, 2_200, 2_400].map((v) =>
      formatUsdAxisTick(v),
    );
    expect(twoKSeries).toEqual(["$1.5k", "$1.8k", "$2k", "$2.2k", "$2.4k"]);
    expect(new Set(twoKSeries).size).toBe(twoKSeries.length);

    const exampleAScale = computeUsdAxisTicks(2_200);
    expect(exampleAScale.domainMax).toBeGreaterThanOrEqual(2_200);
    expect(new Set(exampleAScale.formattedLabels).size).toBe(
      exampleAScale.ticks.length,
    );
    expect(exampleAScale.formattedLabels).toEqual([
      "$0",
      "$600",
      "$1.2k",
      "$1.8k",
      "$2.4k",
    ]);

    const millionsScale = computeUsdAxisTicks(2_200_000);
    expect(new Set(millionsScale.formattedLabels).size).toBe(
      millionsScale.ticks.length,
    );
    expect(millionsScale.formattedLabels).toEqual([
      "$0",
      "$600k",
      "$1.2M",
      "$1.8M",
      "$2.4M",
    ]);

    const tinyScale = computeUsdAxisTicks(0.004);
    expect(new Set(tinyScale.formattedLabels).size).toBe(
      tinyScale.ticks.length,
    );
    expect(tinyScale.formattedLabels).toEqual([
      "$0",
      "$0.001",
      "$0.002",
      "$0.003",
      "$0.004",
    ]);

    const zeroScale = computeUsdAxisTicks(0);
    expect(zeroScale.formattedLabels).toEqual(["$0", "$1"]);
  });
});
