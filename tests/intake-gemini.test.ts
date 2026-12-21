import { describe, expect, it, vi } from "vitest";
import { POST as intakePost } from "@/app/api/intake/route";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_INTAKE_DAILY_BUDGET_USD,
  DEFAULT_INTAKE_MAX_INPUT_CHARS,
  DEFAULT_INTAKE_MAX_OUTPUT_TOKENS,
  DEFAULT_INTAKE_TIMEOUT_MS,
  loadIntakeConfig,
} from "@/lib/ai/config";
import { extractSafeUpstreamErrorInfo, IntakeError } from "@/lib/ai/errors";
import {
  createGeminiIntakeClient,
  normalizeGeminiUsageMetadata,
  type IntakeLlmClient,
} from "@/lib/ai/gemini-client";
import { buildGeminiIntakeJsonSchema } from "@/lib/ai/intake-schema";
import { extractWorkloadsFromDescription } from "@/lib/ai/intake-service";

const TEST_CONFIG = {
  apiKey: "test-mock-key-never-real",
  model: DEFAULT_GEMINI_MODEL,
  timeoutMs: DEFAULT_INTAKE_TIMEOUT_MS,
  maxInputChars: DEFAULT_INTAKE_MAX_INPUT_CHARS,
  maxOutputTokens: DEFAULT_INTAKE_MAX_OUTPUT_TOKENS,
  rateLimitRequests: 5,
  rateLimitWindowSeconds: 60,
  dailyBudgetUsd: DEFAULT_INTAKE_DAILY_BUDGET_USD,
};

function createMockClient(responseText: string): IntakeLlmClient {
  return {
    async extractWorkloadDrafts() {
      return {
        text: responseText,
        usage: normalizeGeminiUsageMetadata(
          {
            promptTokenCount: 620,
            candidatesTokenCount: 180,
            thoughtsTokenCount: 40,
            totalTokenCount: 840,
          },
          DEFAULT_GEMINI_MODEL,
          410,
        ),
      };
    },
  };
}

describe("Gemini AI Intake Integration (Day 3 Milestone 1 — Mocked)", () => {
  it("validates server configuration, applies defaults, and rejects missing or invalid env values", () => {
    const cfg = loadIntakeConfig({ GEMINI_API_KEY: "dummy-key-123" });
    expect(cfg.model).toBe("gemini-3.5-flash-lite");
    expect(cfg.timeoutMs).toBe(15_000);
    expect(cfg.maxInputChars).toBe(4_000);
    expect(cfg.maxOutputTokens).toBe(4_096);
    expect(cfg.dailyBudgetUsd).toBe(5);

    expect(() => loadIntakeConfig({})).toThrowError(IntakeError);
    try {
      loadIntakeConfig({});
    } catch (err) {
      expect(err).toBeInstanceOf(IntakeError);
      expect((err as IntakeError).code).toBe("MISSING_CONFIG");
      expect((err as IntakeError).status).toBe(503);
    }

    try {
      loadIntakeConfig({
        GEMINI_API_KEY: "secret-should-not-leak",
        INTAKE_TIMEOUT_MS: "100",
        INTAKE_DAILY_BUDGET_USD: "-5",
      });
      expect.unreachable("Should have thrown INVALID_CONFIG");
    } catch (err) {
      expect(err).toBeInstanceOf(IntakeError);
      expect((err as IntakeError).code).toBe("INVALID_CONFIG");
      expect((err as IntakeError).message).not.toContain(
        "secret-should-not-leak",
      );
    }
  });

  it("extracts a valid single workload draft and returns normalized usage metadata", async () => {
    const mockPayload = {
      summary: "Extracted 1 support chat workload with explicit metrics.",
      workloads: [
        {
          name: "Customer Support Chat",
          providerId: "anthropic",
          modelId: "claude-sonnet-5-5",
          requestsPerMonth: 500_000,
          avgInputTokens: 1_200,
          avgOutputTokens: 200,
          taskType: "chat",
          qualityRequirement: null,
          repeatedPrefixPercent: 60,
          batchEligiblePercent: 30,
          suppliedFields: [
            "name",
            "providerId",
            "modelId",
            "requestsPerMonth",
            "avgInputTokens",
            "avgOutputTokens",
            "repeatedPrefixPercent",
            "batchEligiblePercent",
          ],
          inferredFields: ["taskType"],
          missingFields: ["qualityRequirement"],
          ambiguousFields: [],
          assumptions: [],
          warnings: [],
          unsupportedModelMention: null,
        },
      ],
      globalWarnings: [],
    };

    const res = await extractWorkloadsFromDescription({
      description:
        "We use Claude Sonnet 5.5 for customer support, 500,000 requests/mo, 1,200 input tokens, 200 output tokens, 60% shared instructions, 30% overnight.",
      client: createMockClient(JSON.stringify(mockPayload)),
      config: TEST_CONFIG,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.workloads).toHaveLength(1);
    expect(res.data.workloads[0]?.providerId).toBe("anthropic");
    expect(res.data.workloads[0]?.requestsPerMonth).toBe(500_000);
    expect(res.data.workloads[0]?.qualityRequirement).toBeNull();
    expect(res.usage.promptTokenCount).toBe(620);
    expect(res.usage.candidatesTokenCount).toBe(180);
    expect(res.usage.thoughtsTokenCount).toBe(40);
    expect(res.usage.billableOutputTokenCount).toBe(220);
    expect(res.usage.totalTokenCount).toBe(840);
  });

  it("extracts multiple workloads with missing and ambiguous fields preserved as null", async () => {
    const mockPayload = {
      summary: "Extracted 2 workloads; flagged ambiguous model reference.",
      workloads: [
        {
          name: "Ticket Classifier",
          providerId: "openai",
          modelId: null,
          requestsPerMonth: 200_000,
          avgInputTokens: null,
          avgOutputTokens: null,
          taskType: "classification_extraction",
          qualityRequirement: "cheapest_that_works",
          repeatedPrefixPercent: null,
          batchEligiblePercent: null,
          suppliedFields: ["name", "requestsPerMonth", "providerId"],
          inferredFields: ["taskType", "qualityRequirement"],
          missingFields: [
            "modelId",
            "avgInputTokens",
            "avgOutputTokens",
            "repeatedPrefixPercent",
            "batchEligiblePercent",
          ],
          ambiguousFields: ["modelId: 'GPT' lacks specific GPT-6 tier"],
          assumptions: [],
          warnings: ["Confirm exact OpenAI model and token sizes."],
          unsupportedModelMention: null,
        },
        {
          name: "Code Assistant",
          providerId: null,
          modelId: null,
          requestsPerMonth: 50_000,
          avgInputTokens: 3_000,
          avgOutputTokens: 500,
          taskType: "code_generation",
          qualityRequirement: "must_stay_frontier",
          repeatedPrefixPercent: 40,
          batchEligiblePercent: 0,
          suppliedFields: [
            "name",
            "requestsPerMonth",
            "avgInputTokens",
            "avgOutputTokens",
            "repeatedPrefixPercent",
          ],
          inferredFields: ["taskType", "qualityRequirement", "batchEligiblePercent"],
          missingFields: ["providerId", "modelId"],
          ambiguousFields: [],
          assumptions: [],
          warnings: [],
          unsupportedModelMention: "legacy-internal-coder-v1",
        },
      ],
      globalWarnings: [],
    };

    const res = await extractWorkloadsFromDescription({
      description: "Two workloads: GPT ticket classifier and internal coder.",
      client: createMockClient(JSON.stringify(mockPayload)),
      config: TEST_CONFIG,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.workloads).toHaveLength(2);
    expect(res.data.workloads[0]?.modelId).toBeNull();
    expect(res.data.workloads[0]?.ambiguousFields[0]).toContain("GPT");
    expect(res.data.workloads[1]?.unsupportedModelMention).toBe(
      "legacy-internal-coder-v1",
    );
  });

  it("rejects empty or oversized input before calling the LLM client", async () => {
    let called = false;
    const spyClient: IntakeLlmClient = {
      async extractWorkloadDrafts() {
        called = true;
        throw new Error("Should not be called");
      },
    };

    const emptyRes = await extractWorkloadsFromDescription({
      description: "   ",
      client: spyClient,
      config: TEST_CONFIG,
    });
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.error.code).toBe("INVALID_INPUT");
      expect(emptyRes.error.status).toBe(400);
    }

    const hugeRes = await extractWorkloadsFromDescription({
      description: "a".repeat(TEST_CONFIG.maxInputChars + 1),
      client: spyClient,
      config: TEST_CONFIG,
    });
    expect(hugeRes.ok).toBe(false);
    if (!hugeRes.ok) {
      expect(hugeRes.error.code).toBe("INPUT_TOO_LARGE");
      expect(hugeRes.error.status).toBe(413);
    }
    expect(called).toBe(false);
  });

  it("rejects malformed JSON and schema-violating responses including unexpected extra fields", async () => {
    const badJson = await extractWorkloadsFromDescription({
      description: "Valid description",
      client: createMockClient("```json {broken"),
      config: TEST_CONFIG,
    });
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) {
      expect(badJson.error.code).toBe("INVALID_OUTPUT");
      expect(badJson.error.status).toBe(502);
    }

    const extraFieldPayload = {
      summary: "Test",
      workloads: [],
      globalWarnings: [],
      estimatedSavingsPercent: 99,
    };
    const badSchema = await extractWorkloadsFromDescription({
      description: "Valid description",
      client: createMockClient(JSON.stringify(extraFieldPayload)),
      config: TEST_CONFIG,
    });
    expect(badSchema.ok).toBe(false);
    if (!badSchema.ok) {
      expect(badSchema.error.code).toBe("INVALID_OUTPUT");
    }
  });

  it("maps timeout/cancellation and provider errors safely without exposing raw secrets", async () => {
    const timeoutClient: IntakeLlmClient = {
      async extractWorkloadDrafts() {
        const err = new Error("The operation was aborted");
        err.name = "AbortError";
        throw err;
      },
    };
    const timeoutRes = await extractWorkloadsFromDescription({
      description: "Valid description",
      client: timeoutClient,
      config: TEST_CONFIG,
    });
    expect(timeoutRes.ok).toBe(false);
    if (!timeoutRes.ok) {
      expect(timeoutRes.error.code).toBe("TIMEOUT");
      expect(timeoutRes.error.status).toBe(504);
    }

    const leakingProviderClient: IntakeLlmClient = {
      async extractWorkloadDrafts() {
        throw new Error("Upstream failed with api_key=AIzaSySECRETLEAK123");
      },
    };
    const providerRes = await extractWorkloadsFromDescription({
      description: "Valid description",
      client: leakingProviderClient,
      config: TEST_CONFIG,
    });
    expect(providerRes.ok).toBe(false);
    if (!providerRes.ok) {
      expect(providerRes.error.code).toBe("PROVIDER_ERROR");
      expect(providerRes.error.status).toBe(503);
      expect(providerRes.error.message).not.toContain("AIzaSySECRETLEAK123");
    }
  });

  it("does not double-count thoughtsTokenCount in totalTokenCount", () => {
    const meta = normalizeGeminiUsageMetadata(
      {
        promptTokenCount: 1000,
        candidatesTokenCount: 250,
        thoughtsTokenCount: 150,
        totalTokenCount: 1400,
      },
      "gemini-3.5-flash-lite",
      320,
    );
    expect(meta.billableOutputTokenCount).toBe(400);
    expect(meta.totalTokenCount).toBe(1400);
  });

  it("generates a flat smoke-test-compatible JSON Schema without $schema, anyOf, or state-exploding bounds", () => {
    const schema = buildGeminiIntakeJsonSchema();
    const serialized = JSON.stringify(schema);
    expect(schema.$schema).toBeUndefined();
    expect(schema.type).toBe("object");
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties).toBeDefined();
    expect(serialized).not.toContain('"anyOf"');
    expect(serialized).not.toContain('"minimum"');
    expect(serialized).not.toContain('"maximum"');
    expect(serialized).not.toContain('"minLength"');
    expect(serialized).not.toContain('"maxLength"');
    expect(serialized).not.toContain('"minItems"');
    expect(serialized).not.toContain('"maxItems"');
    const workloadsProp = (
      schema.properties as Record<string, Record<string, unknown> | undefined>
    ).workloads;
    const itemProps = (
      workloadsProp?.items as
        | { properties?: Record<string, { type?: unknown } | undefined> }
        | undefined
    )?.properties;
    expect(itemProps?.name?.type).toEqual(["string", "null"]);
    expect(itemProps?.requestsPerMonth?.type).toEqual(["integer", "null"]);
    expect(itemProps?.repeatedPrefixPercent?.type).toEqual(["number", "null"]);
  });

  it("sends identical systemInstruction, contents, and generationConfig across countTokens and generateContent without candidateCount", async () => {
    const capturedRequests: Array<{ url: string; body: Record<string, unknown> }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      capturedRequests.push({ url, body });

      if (url.includes(":countTokens")) {
        return new Response(JSON.stringify({ totalTokens: 1018 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: JSON.stringify({ summary: "ok", workloads: [], globalWarnings: [] }) }],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 1018,
            candidatesTokenCount: 20,
            thoughtsTokenCount: 0,
            totalTokenCount: 1038,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const client = createGeminiIntakeClient(TEST_CONFIG, { fetchImpl: mockFetch });
    const tokenCount = await client.countInputTokens?.({ description: "Sample workload" });
    expect(tokenCount).toBe(1018);

    await client.extractWorkloadDrafts({ description: "Sample workload" });
    expect(capturedRequests).toHaveLength(2);

    const countReq = capturedRequests[0]!.body.generateContentRequest as Record<string, unknown>;
    const genBody = capturedRequests[1]!.body;

    expect(countReq.systemInstruction).toEqual(genBody.systemInstruction);
    expect(countReq.contents).toEqual(genBody.contents);
    expect(countReq.generationConfig).toEqual(genBody.generationConfig);
    expect(
      (genBody.generationConfig as Record<string, unknown>).candidateCount,
    ).toBeUndefined();
  });

  it("extracts and logs strictly sanitized upstream status metadata without leaking secrets or prompts", async () => {
    const fakeApiErr = Object.assign(
      new Error(
        JSON.stringify({
          error: {
            code: 400,
            message: "Secret prompt text must never appear in logs",
            status: "INVALID_ARGUMENT",
          },
        }),
      ),
      { name: "ApiError", status: 400 },
    );
    expect(extractSafeUpstreamErrorInfo(fakeApiErr)).toEqual({
      errorName: "ApiError",
      upstreamStatus: 400,
      upstreamCode: "INVALID_ARGUMENT",
    });

    const spyConsole = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const mockFetch: typeof fetch = async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 400,
              message: "API key AIzaSySECRETDO_NOT_LOG invalid prompt description",
              status: "INVALID_ARGUMENT",
            },
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        );

      const client = createGeminiIntakeClient(TEST_CONFIG, { fetchImpl: mockFetch });
      await expect(
        client.extractWorkloadDrafts({ description: "Sensitive user workload prompt" }),
      ).rejects.toMatchObject({ code: "PROVIDER_ERROR", status: 503 });

      expect(spyConsole).toHaveBeenCalledTimes(1);
      const loggedText = JSON.stringify(spyConsole.mock.calls[0]);
      expect(loggedText).toContain("generateContent");
      expect(loggedText).toContain("INVALID_ARGUMENT");
      expect(loggedText).toContain("400");
      expect(loggedText).not.toContain("AIzaSySECRETDO_NOT_LOG");
      expect(loggedText).not.toContain("Sensitive user workload prompt");
      expect(loggedText).not.toContain(TEST_CONFIG.apiKey);
    } finally {
      spyConsole.mockRestore();
    }
  });

  it("keeps public POST /api/intake safely disabled with HTTP 503", async () => {
    const response = await intakePost(
      new Request("http://localhost:3000/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: "Test workload" }),
      }),
    );
    expect(response.status).toBe(503);
    const body = (await response.json()) as {
      ok: boolean;
      error: { code: string; status: number };
    };
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("SERVICE_DISABLED");
    expect(body.error.status).toBe(503);
  });
});
