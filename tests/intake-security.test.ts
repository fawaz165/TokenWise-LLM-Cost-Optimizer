import { vi } from "vitest";
import { createGeminiIntakeClient } from "@/lib/ai/gemini-client";
import { buildCatalogAllowlist } from "@/lib/ai/intake-prompt";
import { buildGeminiIntakeJsonSchema } from "@/lib/ai/intake-schema";
import { getVerifiedIntakeModelPricing } from "@/lib/security/billing-bounds";
import { describe, expect, it } from "vitest";
import { IntakeError } from "@/lib/ai/errors";
import {
  normalizeGeminiUsageMetadata,
  type IntakeLlmClient,
} from "@/lib/ai/gemini-client";
import { PICO_USD_PER_USD } from "@/lib/engine/precision";
import {
  budgetUsdToPicoUsd,
  calculateActualCostPicoUsd,
  calculateMaxRequestCostPicoUsd,
  MODEL_INPUT_TOKEN_LIMIT,
  getUtcBudgetDate,
  HARD_DAILY_BUDGET_CAP_PICO_USD,
} from "@/lib/security/billing-bounds";
import { readBoundedJsonBody } from "@/lib/security/body-reader";
import {
  extractTrustedClientIp,
  hashClientIdentifier,
} from "@/lib/security/client-ip";
import { loadSecurityConfig } from "@/lib/security/config";
import { handleSecureIntakeRequest } from "@/lib/security/intake-guard";
import {
  createInMemorySecurityStoreForTests,
  type IntakeSecurityStore,
} from "@/lib/security/security-store";

const BASE_SECURITY_CONFIG = {
  intakeEnabled: true,
  supabaseUrl: "https://example.supabase.co",
  supabaseServiceRoleKey: "service-role-test-key-never-real",
  ipHashSecret: "hmac-secret-test-value-at-least-16-chars",
  rateLimitRequests: 5,
  rateLimitWindowSeconds: 60,
  dailyBudgetUsd: 5,
  maxBodyBytes: 16_384,
  dbTimeoutMs: 5_000,
};

const BASE_INTAKE_CONFIG = {
  apiKey: "gemini-mock-key-never-real",
  model: "gemini-3.5-flash-lite",
  timeoutMs: 15_000,
  maxInputChars: 4_000,
  maxOutputTokens: 4_096,
  rateLimitRequests: 5,
  rateLimitWindowSeconds: 60,
  dailyBudgetUsd: 5,
};

function makeJsonRequest(
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("http://localhost:3000/api/intake", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function makeValidExtractionJson() {
  return JSON.stringify({
    summary: "One workload draft.",
    workloads: [
      {
        name: "Support Chat",
        providerId: "anthropic",
        modelId: "claude-sonnet-5-5",
        requestsPerMonth: 500_000,
        avgInputTokens: 1_200,
        avgOutputTokens: 200,
        taskType: "chat",
        qualityRequirement: "good_enough",
        repeatedPrefixPercent: 60,
        batchEligiblePercent: 30,
        suppliedFields: [
          "name",
          "providerId",
          "modelId",
          "requestsPerMonth",
          "avgInputTokens",
          "avgOutputTokens",
          "taskType",
          "qualityRequirement",
          "repeatedPrefixPercent",
          "batchEligiblePercent",
        ],
        inferredFields: [],
        missingFields: [],
        ambiguousFields: [],
        assumptions: [],
        warnings: [],
        unsupportedModelMention: null,
      },
    ],
    globalWarnings: [],
  });
}

function makeMockLlmClient(
  override?: () => Promise<{ text: string; usage: ReturnType<typeof normalizeGeminiUsageMetadata> }>,
  options?: { omitCountTokens?: boolean; countedInputTokens?: number },
): { client: IntakeLlmClient; getCallCount: () => number } {
  let calls = 0;
  return {
    getCallCount: () => calls,
    client: {
      ...(options?.omitCountTokens
        ? {}
        : {
            async countInputTokens() {
              return options?.countedInputTokens ?? 750;
            },
          }),
      async extractWorkloadDrafts() {
        calls += 1;
        if (override) return override();
        return {
          text: makeValidExtractionJson(),
          usage: normalizeGeminiUsageMetadata(
            {
              promptTokenCount: 600,
              candidatesTokenCount: 150,
              thoughtsTokenCount: 25,
              totalTokenCount: 775,
            },
            "gemini-3.5-flash-lite",
            300,
          ),
        };
      },
    },
  };
}

describe("Security Controls, Rate Limiting & Hard $5 Budget (Day 3 Milestone 4)", () => {
  it("validates security config, enforces <= $5 hard cap, and never leaks secrets", () => {
    const valid = loadSecurityConfig({
      INTAKE_ENABLED: "false",
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "super-secret-role-key",
      INTAKE_IP_HASH_SECRET: "1234567890abcdef1234567890abcdef",
      INTAKE_DAILY_BUDGET_USD: "5",
    });
    expect(valid.intakeEnabled).toBe(false);
    expect(valid.dailyBudgetUsd).toBe(5);

    expect(() =>
      loadSecurityConfig({
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "super-secret-role-key",
        INTAKE_IP_HASH_SECRET: "1234567890abcdef1234567890abcdef",
        INTAKE_DAILY_BUDGET_USD: "5.01",
      }),
    ).toThrowError(IntakeError);

    try {
      loadSecurityConfig({
        SUPABASE_URL: "not-a-url",
        SUPABASE_SERVICE_ROLE_KEY: "leak-check-secret-999",
      });
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect((err as Error).message).not.toContain("leak-check-secret-999");
    }
  });

  it("reads bounded JSON bodies safely and rejects spoofed oversized payloads with 413", async () => {
    const hugeStream = new Request("http://localhost:3000/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "x".repeat(20_000) }),
    });
    await expect(readBoundedJsonBody(hugeStream, 16_384)).rejects.toMatchObject({
      code: "INPUT_TOO_LARGE",
      status: 413,
    });

    const badJson = new Request("http://localhost:3000/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not json",
    });
    await expect(readBoundedJsonBody(badJson, 16_384)).rejects.toMatchObject({
      code: "INVALID_INPUT",
      status: 400,
    });
  });

  it("extracts trusted platform IP headers only, ignores spoofed x-forwarded-for and untrusted cf-connecting-ip, rejects malformed IPs, and HMAC-hashes identifiers", () => {
    const spoofed = new Headers({ "x-forwarded-for": "1.2.3.4" });
    const idSpoofed = extractTrustedClientIp(spoofed);
    expect(idSpoofed.source).toBe("unknown_shared_bucket");

    const spoofedCf = new Headers({ "cf-connecting-ip": "198.51.100.77" });
    expect(extractTrustedClientIp(spoofedCf).source).toBe(
      "unknown_shared_bucket",
    );
    expect(
      extractTrustedClientIp(spoofedCf, true),
    ).toMatchObject({ source: "unknown_shared_bucket" });

    const malformed = new Headers({ "x-vercel-forwarded-for": "999.999.999.999" });
    expect(extractTrustedClientIp(malformed, true).source).toBe(
      "unknown_shared_bucket",
    );

    const vercel = new Headers({ "x-vercel-forwarded-for": "203.0.113.10" });
    const idVercel = extractTrustedClientIp(vercel, true);
    expect(idVercel).toEqual({ rawIp: "203.0.113.10", source: "vercel" });

    const hashed = hashClientIdentifier(idVercel, BASE_SECURITY_CONFIG.ipHashSecret);
    expect(hashed).not.toContain("203.0.113.10");
    expect(hashed).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects unsupported model overrides and fails closed when exact countInputTokens is unavailable", async () => {
    const store = createInMemorySecurityStoreForTests();
    const llmNoCounter = makeMockLlmClient(undefined, { omitCountTokens: true });

    const unsupportedModelRes = await handleSecureIntakeRequest(
      makeJsonRequest({ description: "Valid workload" }),
      {
        securityConfig: BASE_SECURITY_CONFIG,
        intakeConfig: { ...BASE_INTAKE_CONFIG, model: "unverified-model-x" },
        securityStore: store,
        llmClient: llmNoCounter.client,
      },
    );
    expect(unsupportedModelRes.status).toBe(503);
    expect(llmNoCounter.getCallCount()).toBe(0);

    const noCountTokensRes = await handleSecureIntakeRequest(
      makeJsonRequest({ description: "Valid workload" }),
      {
        securityConfig: BASE_SECURITY_CONFIG,
        intakeConfig: BASE_INTAKE_CONFIG,
        securityStore: store,
        llmClient: llmNoCounter.client,
      },
    );
    expect(noCountTokensRes.status).toBe(503);
    expect(llmNoCounter.getCallCount()).toBe(0);
  });

  it("computes exact BigInt pico-USD ceilings and actual usage costs without floating-point drift", () => {
    expect(budgetUsdToPicoUsd(5)).toBe(HARD_DAILY_BUDGET_CAP_PICO_USD);
    expect(HARD_DAILY_BUDGET_CAP_PICO_USD).toBe(5n * PICO_USD_PER_USD);
    expect(() => budgetUsdToPicoUsd(5.5)).toThrow();

    expect(MODEL_INPUT_TOKEN_LIMIT).toBe(1_048_576);
    const maxPico = calculateMaxRequestCostPicoUsd({
      inputTokensUpperBound: 8_000,
      maxOutputTokens: 4_096,
    });
    // 8,000 * 300,000 + 4,096 * 2,500,000 = 2,400,000,000 + 10,240,000,000 = 12,640,000,000 picoUSD ($0.01264)
    expect(maxPico).toBe(12_640_000_000n);

    const actualPico = calculateActualCostPicoUsd({
      promptTokenCount: 600,
      billableOutputTokenCount: 175,
    });
    // 600 * 300,000 + 175 * 2,500,000 = 180,000,000 + 437,500,000 = 617,500,000 picoUSD
    expect(actualPico).toBe(617_500_000n);
  });

  it("keeps POST /api/intake disabled (503) when INTAKE_ENABLED is not true", async () => {
    const llm = makeMockLlmClient();
    const res = await handleSecureIntakeRequest(
      makeJsonRequest({ description: "Support chat" }),
      {
        env: { INTAKE_ENABLED: "false" },
        llmClient: llm.client,
      },
    );
    expect(res.status).toBe(503);
    expect(llm.getCallCount()).toBe(0);
  });

  it("enforces per-IP rate limiting (5 req / 60s), Retry-After, independent IPs, and window expiry", async () => {
    let nowMs = Date.UTC(2026, 11, 19, 12, 0, 0);
    const store = createInMemorySecurityStoreForTests({ nowFn: () => nowMs });
    const llm = makeMockLlmClient();

    for (let i = 0; i < 5; i++) {
      const res = await handleSecureIntakeRequest(
        makeJsonRequest(
          { description: "Valid workload description" },
          { "x-vercel-forwarded-for": "198.51.100.1" },
        ),
        {
          env: { VERCEL: "1" },
          securityConfig: BASE_SECURITY_CONFIG,
          intakeConfig: BASE_INTAKE_CONFIG,
          securityStore: store,
          llmClient: llm.client,
          nowFn: () => new Date(nowMs),
        },
      );
      expect(res.status).toBe(200);
    }

    // 6th request from same IP -> 429 RATE_LIMITED without calling LLM
    const blocked = await handleSecureIntakeRequest(
      makeJsonRequest(
        { description: "Valid workload description" },
        { "x-vercel-forwarded-for": "198.51.100.1" },
      ),
      {
        env: { VERCEL: "1" },
        securityConfig: BASE_SECURITY_CONFIG,
        intakeConfig: BASE_INTAKE_CONFIG,
        securityStore: store,
        llmClient: llm.client,
        nowFn: () => new Date(nowMs),
      },
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(llm.getCallCount()).toBe(5);

    // Different IP is independent
    const otherIp = await handleSecureIntakeRequest(
      makeJsonRequest(
        { description: "Valid workload description" },
        { "x-vercel-forwarded-for": "198.51.100.2" },
      ),
      {
        env: { VERCEL: "1" },
        securityConfig: BASE_SECURITY_CONFIG,
        intakeConfig: BASE_INTAKE_CONFIG,
        securityStore: store,
        llmClient: llm.client,
        nowFn: () => new Date(nowMs),
      },
    );
    expect(otherIp.status).toBe(200);

    // Advance past 60s window -> allowed again
    nowMs += 61_000;
    const afterExpiry = await handleSecureIntakeRequest(
      makeJsonRequest(
        { description: "Valid workload description" },
        { "x-vercel-forwarded-for": "198.51.100.1" },
      ),
      {
        env: { VERCEL: "1" },
        securityConfig: BASE_SECURITY_CONFIG,
        intakeConfig: BASE_INTAKE_CONFIG,
        securityStore: store,
        llmClient: llm.client,
        nowFn: () => new Date(nowMs),
      },
    );
    expect(afterExpiry.status).toBe(200);
  });

  it("enforces atomic budget cap, releases unused reservation, handles duplicates, and prevents overspending under concurrent test reservations", async () => {
    const store = createInMemorySecurityStoreForTests();
    const cap = 100n;

    // Below cap
    const r1 = await store.reserveDailyBudget({
      requestId: "req-1",
      budgetDate: "2026-12-19",
      reservePicoUsd: 60n,
      capPicoUsd: cap,
      modelId: "gemini-3.5-flash-lite",
    });
    expect(r1.granted).toBe(true);

    // Duplicate request_id rejected
    const dup = await store.reserveDailyBudget({
      requestId: "req-1",
      budgetDate: "2026-12-19",
      reservePicoUsd: 10n,
      capPicoUsd: cap,
      modelId: "gemini-3.5-flash-lite",
    });
    expect(dup.granted).toBe(false);
    expect(dup.reason).toBe("duplicate_request");

    // Settle req-1 for 20n -> releases 40n back into budget
    const s1 = await store.settleDailyBudget({
      requestId: "req-1",
      actualPicoUsd: 20n,
      outcome: "settled",
    });
    expect(s1.applied).toBe(true);
    expect(s1.settledTotalPicoUsd).toBe(20n);
    expect(s1.reservedTotalPicoUsd).toBe(0n);

    // Duplicate settlement is idempotent
    const s1Dup = await store.settleDailyBudget({
      requestId: "req-1",
      actualPicoUsd: 99n,
      outcome: "settled",
    });
    expect(s1Dup.applied).toBe(false);
    expect(s1Dup.settledTotalPicoUsd).toBe(20n);

    // Remaining balance is 80n; 3 concurrent requests of 40n each -> at most 2 succeed
    const results = await Promise.all([
      store.reserveDailyBudget({
        requestId: "c-1",
        budgetDate: "2026-12-19",
        reservePicoUsd: 40n,
        capPicoUsd: cap,
        modelId: "gemini-3.5-flash-lite",
      }),
      store.reserveDailyBudget({
        requestId: "c-2",
        budgetDate: "2026-12-19",
        reservePicoUsd: 40n,
        capPicoUsd: cap,
        modelId: "gemini-3.5-flash-lite",
      }),
      store.reserveDailyBudget({
        requestId: "c-3",
        budgetDate: "2026-12-19",
        reservePicoUsd: 40n,
        capPicoUsd: cap,
        modelId: "gemini-3.5-flash-lite",
      }),
    ]);
    expect(results.filter((r) => r.granted)).toHaveLength(2);
    expect(results.filter((r) => !r.granted && r.reason === "budget_exceeded")).toHaveLength(1);
  });

  it("retains full reservation on timeout/provider failure, halts on cost overrun, and settles across UTC midnight rollover", async () => {
    const store = createInMemorySecurityStoreForTests();
    const beforeMidnight = new Date("2026-12-19T23:59:59Z");
    const preMidnightDate = getUtcBudgetDate(beforeMidnight);
    expect(preMidnightDate).toBe("2026-12-19");

    // 1. Timeout retains full reservation
    const timeoutLlm = makeMockLlmClient(async () => {
      const err = new Error("Request aborted");
      err.name = "AbortError";
      throw err;
    });
    const timeoutRes = await handleSecureIntakeRequest(
      makeJsonRequest(
        { description: "Valid workload" },
        { "x-vercel-forwarded-for": "203.0.113.50" },
      ),
      {
        securityConfig: BASE_SECURITY_CONFIG,
        intakeConfig: BASE_INTAKE_CONFIG,
        securityStore: store,
        llmClient: timeoutLlm.client,
        nowFn: () => beforeMidnight,
        requestIdFn: () => "timeout-req-1",
      },
    );
    expect(timeoutRes.status).toBe(504);

    // Settling a pre-midnight event stays pinned to 2026-12-19 even if queried later
    const postCheck = await store.settleDailyBudget({
      requestId: "timeout-req-1",
      actualPicoUsd: 0n,
      outcome: "settled",
    });
    expect(postCheck.applied).toBe(false);
    expect(postCheck.status).toBe("retained");
    expect(postCheck.budgetDate).toBe("2026-12-19");

    // 2. Overrun halts further paid requests
    await store.reserveDailyBudget({
      requestId: "overrun-1",
      budgetDate: "2026-12-20",
      reservePicoUsd: 100n,
      capPicoUsd: 1_000n,
      modelId: "gemini-3.5-flash-lite",
    });
    const overrun = await store.settleDailyBudget({
      requestId: "overrun-1",
      actualPicoUsd: 250n,
      outcome: "settled",
    });
    expect(overrun.status).toBe("overrun_halted");
    const blockedAfterOverrun = await store.reserveDailyBudget({
      requestId: "after-overrun",
      budgetDate: "2026-12-20",
      reservePicoUsd: 10n,
      capPicoUsd: 1_000n,
      modelId: "gemini-3.5-flash-lite",
    });
    expect(blockedAfterOverrun.granted).toBe(false);
    expect(blockedAfterOverrun.reason).toBe("budget_halted");

    // Global safety halt MUST persist across UTC day rollover!
    const blockedNextDay = await store.reserveDailyBudget({
      requestId: "next-day-after-overrun",
      budgetDate: "2026-12-21",
      reservePicoUsd: 10n,
      capPicoUsd: 1_000n,
      modelId: "gemini-3.5-flash-lite",
    });
    expect(blockedNextDay.granted).toBe(false);
    expect(blockedNextDay.reason).toBe("budget_halted");
  });

  it("fails closed with 503 SECURITY_UNAVAILABLE when the database fails and never invokes Gemini", async () => {
    const failingStore: IntakeSecurityStore = {
      async consumeRateLimit() {
        throw new IntakeError(
          "SECURITY_UNAVAILABLE",
          "Rate limit security store is temporarily unavailable.",
          503,
        );
      },
      async reserveDailyBudget() {
        throw new Error("Should not reach reserve");
      },
      async settleDailyBudget() {
        throw new Error("Should not reach settle");
      },
    };
    const llm = makeMockLlmClient();
    const res = await handleSecureIntakeRequest(
      makeJsonRequest({ description: "Valid workload" }),
      {
        securityConfig: BASE_SECURITY_CONFIG,
        intakeConfig: BASE_INTAKE_CONFIG,
        securityStore: failingStore,
        llmClient: llm.client,
      },
    );
    expect(res.status).toBe(503);
    expect(llm.getCallCount()).toBe(0);
  });
});

describe("Milestone 4 audit regressions", () => {
  it("counts the complete generateContentRequest with a mocked provider", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)).generateContentRequest;
      expect(body.model).toBe("models/gemini-3.5-flash-lite");
      expect(JSON.stringify(body)).toContain("sample workload");
      expect(JSON.stringify(body)).toContain(buildCatalogAllowlist().split("\n")[0]);
      expect(body.systemInstruction.parts[0].text).toBeTruthy();
      expect(body.generationConfig.responseJsonSchema).toEqual(buildGeminiIntakeJsonSchema());
      expect(body.generationConfig.maxOutputTokens).toBe(BASE_INTAKE_CONFIG.maxOutputTokens);
      return Response.json({ totalTokens: 888 });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const client = createGeminiIntakeClient(BASE_INTAKE_CONFIG);
      await expect(client.countInputTokens!({ description: "sample workload" })).resolves.toBe(888);
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each(["constructor", "__proto__", "toString"])("rejects inherited pricing key %s", (key) => {
    expect(() => getVerifiedIntakeModelPricing(key)).toThrow();
  });

  it.each([undefined, {}, { promptTokenCount: 4, totalTokenCount: 6 },
    { promptTokenCount: 2, candidatesTokenCount: -1, totalTokenCount: 1 },
    { promptTokenCount: 1.5, totalTokenCount: 1.5 },
  ])("rejects incomplete or inconsistent metadata %j", (usage) => {
    expect(() => normalizeGeminiUsageMetadata(usage, BASE_INTAKE_CONFIG.model, 1)).toThrow();
  });

  it("ignores off-platform headers, chains and scoped IPv6", () => {
    for (const ip of ["192.0.2.1, 192.0.2.2", "fe80::1%net", "192.0.2.1:80"]) {
      const headers = new Headers({ "x-vercel-forwarded-for": ip });
      expect(extractTrustedClientIp(headers, true).source).toBe("unknown_shared_bucket");
    }
    const headers = new Headers({ "x-vercel-forwarded-for": "2001:db8:0::1" });
    expect(extractTrustedClientIp(headers).source).toBe("unknown_shared_bucket");
    expect(extractTrustedClientIp(headers, true).rawIp).toBe("2001:db8::1");
  });

  it("wires production Gemini client by default, fails closed when countTokens fails, and enforces $0.3248128 reservation cap", async () => {
    // 1. Default client fail-closed when upstream :countTokens is unavailable
    const fetchFail = vi.fn(async () => new Response("Unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetchFail);
    try {
      const failRes = await handleSecureIntakeRequest(
        makeJsonRequest({ description: "Valid workload" }),
        {
          securityConfig: BASE_SECURITY_CONFIG,
          intakeConfig: BASE_INTAKE_CONFIG,
          securityStore: createInMemorySecurityStoreForTests(),
        },
      );
      expect(failRes.status).toBe(503);
      expect(fetchFail).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }

    // 2. Exact max reservation calculation (MODEL_INPUT_TOKEN_LIMIT * $0.30/1M + 4096 * $2.50/1M = $0.3248128)
    const store = createInMemorySecurityStoreForTests();
    let capturedReserve = 0n;
    const spyStore: IntakeSecurityStore = {
      ...store,
      async reserveDailyBudget(params) {
        capturedReserve = params.reservePicoUsd;
        return store.reserveDailyBudget(params);
      },
    };
    const llm = makeMockLlmClient();
    const okRes = await handleSecureIntakeRequest(
      makeJsonRequest({ description: "Valid workload" }),
      {
        securityConfig: BASE_SECURITY_CONFIG,
        intakeConfig: BASE_INTAKE_CONFIG,
        securityStore: spyStore,
        llmClient: llm.client,
      },
    );
    expect(okRes.status).toBe(200);
    expect(capturedReserve).toBe(324_812_800_000n);
  });

  it("records an overrun even when the response is malformed", async () => {
    const store = createInMemorySecurityStoreForTests();
    const llm = makeMockLlmClient(async () => ({
      text: "{",
      usage: normalizeGeminiUsageMetadata({
        promptTokenCount: 10, candidatesTokenCount: 200_000, totalTokenCount: 200_010,
      }, BASE_INTAKE_CONFIG.model, 2),
    }));
    const response = await handleSecureIntakeRequest(makeJsonRequest({ description: "Valid workload" }), {
      securityConfig: BASE_SECURITY_CONFIG, intakeConfig: BASE_INTAKE_CONFIG,
      securityStore: store, llmClient: llm.client,
    });
    expect(response.status).toBe(503);
    expect((await store.reserveDailyBudget({
      requestId: "later", budgetDate: "2030-01-01", reservePicoUsd: 1n,
      capPicoUsd: 5n, modelId: BASE_INTAKE_CONFIG.model,
    })).reason).toBe("budget_halted");
  });
});
