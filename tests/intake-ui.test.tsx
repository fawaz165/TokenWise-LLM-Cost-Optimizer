import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExtractedWorkloadReview } from "@/components/calculator/ExtractedWorkloadReview";
import { IntakeErrorNotice } from "@/components/calculator/IntakeErrorNotice";
import { NaturalLanguageIntake } from "@/components/calculator/NaturalLanguageIntake";
import { WorkloadCalculator } from "@/components/calculator/WorkloadCalculator";
import { WorkloadInputMode } from "@/components/calculator/WorkloadInputMode";
import {
  formatIntakeErrorMessage,
  INTAKE_CLIENT_MAX_INPUT_CHARS,
  INTAKE_EXAMPLE_DESCRIPTIONS,
  requestWorkloadExtraction,
  type IntakeFetchFn,
} from "@/lib/ai/intake-client";
import { convertDraftToWorkload } from "@/lib/ai/intake-normalization";
import {
  createIntakeRequestTracker,
  mergeExtractedWorkloads,
} from "@/lib/ai/intake-workflow";
import { getModelById } from "@/lib/pricing/catalog";
import type { DraftWorkloadExtraction, IntakeExtractionPayload } from "@/types/intake";
import type { Workload } from "@/types/workload";

function makeCompleteDraft(
  overrides: Partial<DraftWorkloadExtraction> = {},
): DraftWorkloadExtraction {
  return {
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
    ...overrides,
  };
}

function makeResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Natural-Language Intake Client Adapter & UI (Day 3 Milestone 3)", () => {
  it("keeps client intake adapter free of server-only SDK imports and secrets", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/lib/ai/intake-client.ts"),
      "utf-8",
    );
    const importLines = source
      .split(/\r?\n/)
      .filter((line) => /^\s*import\b|from\s+["']/.test(line))
      .join("\n");
    expect(importLines).not.toContain("@google/genai");
    expect(importLines).not.toContain("gemini-client");
    expect(importLines).not.toContain("intake-service");
    expect(importLines).not.toContain("./config");
    expect(source).not.toContain("GEMINI_API_KEY");
  });

  it("provides three illustrative examples referencing real catalog models where specified", () => {
    expect(INTAKE_EXAMPLE_DESCRIPTIONS).toHaveLength(3);
    expect(getModelById("anthropic", "claude-sonnet-5-5")).toBeDefined();
    expect(INTAKE_EXAMPLE_DESCRIPTIONS[0]?.description).toContain(
      "claude-sonnet-5-5",
    );
    expect(getModelById("openai", "gpt-6.3-astra")).toBeDefined();
    expect(getModelById("google", "gemini-4-carbon")).toBeDefined();
    expect(INTAKE_EXAMPLE_DESCRIPTIONS[1]?.description).toContain(
      "gpt-6.3-astra",
    );
    expect(INTAKE_EXAMPLE_DESCRIPTIONS[1]?.description).toContain(
      "gemini-4-carbon",
    );
    expect(INTAKE_EXAMPLE_DESCRIPTIONS[2]?.description).toContain(
      "Claude Sonnet",
    );
    expect(INTAKE_EXAMPLE_DESCRIPTIONS[2]?.description).toContain("per day");
  });

  it("validates empty and oversized input client-side before issuing HTTP requests", async () => {
    let called = false;
    const spyFetch: IntakeFetchFn = async () => {
      called = true;
      return makeResponse(200, {});
    };

    const emptyRes = await requestWorkloadExtraction({
      description: "   ",
      fetchImpl: spyFetch,
    });
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.error.code).toBe("INVALID_INPUT");
      expect(emptyRes.error.status).toBe(400);
    }

    const tooLong = await requestWorkloadExtraction({
      description: "x".repeat(INTAKE_CLIENT_MAX_INPUT_CHARS + 1),
      fetchImpl: spyFetch,
    });
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.error.code).toBe("INPUT_TOO_LARGE");
      expect(tooLong.error.status).toBe(413);
    }
    expect(called).toBe(false);
  });

  it("maps HTTP 503 error codes distinctly and handles 429, budget exhaustion, 504 timeout, network failure, and invalid responses safely", async () => {
    const disabledMessage = formatIntakeErrorMessage({
      code: "SERVICE_DISABLED",
      status: 503,
      message: "disabled",
    });
    expect(disabledMessage).toContain("temporarily unavailable");
    expect(disabledMessage).toContain("disabled");

    const missingConfigMessage = formatIntakeErrorMessage({
      code: "MISSING_CONFIG",
      status: 503,
      message: "missing config",
    });
    expect(missingConfigMessage).toContain("server configuration is incomplete");

    const invalidConfigMessage = formatIntakeErrorMessage({
      code: "INVALID_CONFIG",
      status: 503,
      message: "invalid config",
    });
    expect(invalidConfigMessage).toContain("server configuration is incomplete");

    const securityMessage = formatIntakeErrorMessage({
      code: "SECURITY_UNAVAILABLE",
      status: 503,
      message: "security unavailable",
    });
    expect(securityMessage).toContain("security controls");

    const providerMessage = formatIntakeErrorMessage({
      code: "PROVIDER_ERROR",
      status: 503,
      message: "upstream failed",
    });
    expect(providerMessage).toContain("upstream provider error");

    expect(
      new Set([
        disabledMessage,
        missingConfigMessage,
        securityMessage,
        providerMessage,
      ]).size,
    ).toBe(4);

    expect(
      formatIntakeErrorMessage({
        code: "PROVIDER_ERROR",
        status: 429,
        message: "Daily AI budget exceeded",
      }),
    ).toContain("budget has been reached");

    expect(
      formatIntakeErrorMessage({
        code: "PROVIDER_ERROR",
        status: 429,
        message: "Rate limit exceeded",
      }),
    ).toContain("Too many extraction requests");

    const disabledRes = await requestWorkloadExtraction({
      description: "Valid workload description",
      fetchImpl: async () =>
        makeResponse(503, {
          ok: false,
          error: {
            code: "SERVICE_DISABLED",
            status: 503,
            message: "AI extraction is not enabled yet.",
          },
        }),
    });
    expect(disabledRes.ok).toBe(false);
    if (!disabledRes.ok) {
      expect(disabledRes.error.status).toBe(503);
      expect(disabledRes.error.message).toContain("manual entry");
    }

    const networkRes = await requestWorkloadExtraction({
      description: "Valid workload description",
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    expect(networkRes.ok).toBe(false);
    if (!networkRes.ok) {
      expect(networkRes.error.message).toContain("Network error");
    }

    const badPayloadRes = await requestWorkloadExtraction({
      description: "Valid workload description",
      fetchImpl: async () =>
        makeResponse(200, {
          ok: true,
          data: { summary: "Broken", workloads: [] },
        }),
    });
    expect(badPayloadRes.ok).toBe(false);
    if (!badPayloadRes.ok) {
      expect(badPayloadRes.error.code).toBe("INVALID_OUTPUT");
    }

    const controller = new AbortController();
    controller.abort();
    const abortedRes = await requestWorkloadExtraction({
      description: "Valid workload description",
      signal: controller.signal,
      fetchImpl: async () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      },
    });
    expect(abortedRes.ok).toBe(false);
    if (!abortedRes.ok) {
      expect(abortedRes.error.code).toBe("TIMEOUT");
    }
  });

  it("accepts and validates a mocked successful extraction payload end-to-end", async () => {
    const mockPayload: IntakeExtractionPayload = {
      summary: "Extracted 1 workload draft.",
      workloads: [makeCompleteDraft()],
      globalWarnings: [],
    };

    const res = await requestWorkloadExtraction({
      description: "Anthropic claude-sonnet-5-5 support chat",
      fetchImpl: async () =>
        makeResponse(200, {
          ok: true,
          data: mockPayload,
          usage: {
            promptTokenCount: 510,
            candidatesTokenCount: 160,
            thoughtsTokenCount: 0,
            billableOutputTokenCount: 160,
            totalTokenCount: 670,
            model: "gemini-3.5-flash-lite",
            latencyMs: 320,
          },
        }),
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.workloads).toHaveLength(1);
    const converted = convertDraftToWorkload(res.data.workloads[0]!, "ai-1");
    expect(converted.ok).toBe(true);
  });

  it("renders accessible input mode tabs, intake form, privacy notice, and manual fallback notice", () => {
    const modeHtml = renderToStaticMarkup(
      <WorkloadInputMode mode="manual" onModeChange={() => {}} />,
    );
    expect(modeHtml).toContain('role="tablist"');
    expect(modeHtml).toContain("Manual entry");
    expect(modeHtml).toContain("Describe with AI");

    const intakeHtml = renderToStaticMarkup(
      <NaturalLanguageIntake
        description="Sample description"
        onDescriptionChange={() => {}}
        onExtracted={() => {}}
        onManualFallback={() => {}}
      />,
    );
    expect(intakeHtml).toContain("Describe your LLM workloads");
    expect(intakeHtml).toContain("4,000 characters");
    expect(intakeHtml).toContain("Example A");
    expect(intakeHtml).toContain("Example B");
    expect(intakeHtml).toContain("Example C");
    expect(intakeHtml).toContain("sent to Gemini for workload extraction");
    expect(intakeHtml).toContain("Extract my workloads");
    expect(intakeHtml).toContain("Availability notice:");
    expect(intakeHtml).toContain("depends on server configuration");
    expect(intakeHtml).not.toContain("Live AI extraction is currently disabled");

    const errHtml = renderToStaticMarkup(
      <IntakeErrorNotice
        message="AI extraction is temporarily unavailable. You can still calculate savings using manual entry."
        onManualFallback={() => {}}
      />,
    );
    expect(errHtml).toContain('role="alert"');
    expect(errHtml).toContain("Enter workloads manually");
  });

  it("renders ExtractedWorkloadReview with Supplied, Inferred, Missing, Unsupported model badges, assumptions, and max-10 append warning", () => {
    const incompletePayload: IntakeExtractionPayload = {
      summary: "Incomplete draft requiring confirmation.",
      workloads: [
        makeCompleteDraft({
          modelId: null,
          avgInputTokens: null,
          avgOutputTokens: null,
          qualityRequirement: null,
          repeatedPrefixPercent: null,
          batchEligiblePercent: null,
          suppliedFields: ["name", "providerId", "taskType"],
          inferredFields: ["requestsPerMonth"],
          missingFields: [
            "modelId",
            "avgInputTokens",
            "avgOutputTokens",
            "qualityRequirement",
            "repeatedPrefixPercent",
            "batchEligiblePercent",
          ],
          ambiguousFields: ["modelId: 'Claude Sonnet' lacks version"],
          assumptions: [
            "Monthly requests estimated using a 30-day month.",
          ],
          warnings: ["Verify token counts before migrating."],
          unsupportedModelMention: "legacy-internal-v1",
        }),
      ],
      globalWarnings: ["Review missing fields before calculation."],
    };

    const reviewHtml = renderToStaticMarkup(
      <ExtractedWorkloadReview
        payload={incompletePayload}
        existingWorkloadCount={10}
        onApply={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(reviewHtml).toContain("Needs completion");
    expect(reviewHtml).toContain("Supplied");
    expect(reviewHtml).toContain("Inferred");
    expect(reviewHtml).toContain("Missing");
    expect(reviewHtml).toContain("Unsupported model");
    expect(reviewHtml).toContain("legacy-internal-v1");
    expect(reviewHtml).toContain(
      "Monthly requests estimated using a 30-day month.",
    );
    expect(reviewHtml).toContain("exceeds the maximum of 10");
    expect(reviewHtml).toContain("Add extracted workloads");
    expect(reviewHtml).toContain("Replace existing workloads");
    expect(reviewHtml).toContain("AI extraction claims, not independently verified");
  });

  it("keeps manual entry as the default active tab on WorkloadCalculator", () => {
    const html = renderToStaticMarkup(<WorkloadCalculator />);
    expect(html).toContain('id="input-mode-tab-manual"');
    expect(html).toContain('id="input-mode-tab-ai"');
    expect(html).toContain('id="input-mode-panel-manual"');
    expect(html).toContain('id="input-mode-panel-ai"');
    expect(html).toContain("Review workload");
    expect(html).toContain("Describe your LLM workloads");
  });

  it("handles append, replace, max-10 enforcement, and stale result invalidation behaviorally", () => {
    const baseWorkload: Workload = {
      id: "workload-1",
      name: "Existing",
      providerId: "openai",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
      taskType: "chat",
      qualityRequirement: "good_enough",
      repeatedPrefixPercent: 40,
      batchEligiblePercent: 0,
    };

    const incomingDuplicateId: Workload = {
      ...baseWorkload,
      id: "workload-1",
      name: "Incoming AI Draft",
    };

    // Append deduplicates colliding IDs and invalidates existing results.
    const appended = mergeExtractedWorkloads({
      existing: [baseWorkload],
      incoming: [incomingDuplicateId],
      mode: "append",
      hasExistingResults: true,
    });
    expect(appended.ok).toBe(true);
    if (appended.ok) {
      expect(appended.workloads).toHaveLength(2);
      expect(appended.workloads[0]?.id).toBe("workload-1");
      expect(appended.workloads[1]?.id).not.toBe("workload-1");
      expect(appended.shouldInvalidateResults).toBe(true);
      expect(appended.showStaleNotice).toBe(true);
    }

    // Replace swaps workloads cleanly and invalidates prior results.
    const replaced = mergeExtractedWorkloads({
      existing: [baseWorkload],
      incoming: [incomingDuplicateId],
      mode: "replace",
      hasExistingResults: true,
    });
    expect(replaced.ok).toBe(true);
    if (replaced.ok) {
      expect(replaced.workloads).toHaveLength(1);
      expect(replaced.workloads[0]?.name).toBe("Incoming AI Draft");
      expect(replaced.shouldInvalidateResults).toBe(true);
    }

    // Append beyond MAX_WORKLOADS (10) is rejected cleanly.
    const tenExisting = Array.from({ length: 10 }, (_, i) => ({
      ...baseWorkload,
      id: `w-${i + 1}`,
    }));
    const overflowAppend = mergeExtractedWorkloads({
      existing: tenExisting,
      incoming: [incomingDuplicateId],
      mode: "append",
      hasExistingResults: false,
    });
    expect(overflowAppend.ok).toBe(false);
  });

  it("supports missing-field correction before canonical conversion and protects against cancelled or stale responses", () => {
    // 1. Incomplete draft fails conversion, then succeeds after user fills missing fields.
    const incompleteDraft = makeCompleteDraft({
      modelId: null,
      avgInputTokens: null,
      qualityRequirement: null,
      suppliedFields: ["name", "providerId", "requestsPerMonth", "avgOutputTokens", "taskType", "repeatedPrefixPercent", "batchEligiblePercent"],
      missingFields: ["modelId", "avgInputTokens", "qualityRequirement"],
    });
    expect(convertDraftToWorkload(incompleteDraft, "ai-fixed").ok).toBe(false);

    const correctedDraft: DraftWorkloadExtraction = {
      ...incompleteDraft,
      modelId: "claude-sonnet-5-5",
      avgInputTokens: 1_500,
      qualityRequirement: "good_enough",
    };
    const converted = convertDraftToWorkload(correctedDraft, "ai-fixed");
    expect(converted.ok).toBe(true);
    if (converted.ok) {
      expect(converted.workload.modelId).toBe("claude-sonnet-5-5");
      expect(converted.workload.avgInputTokens).toBe(1_500);
    }

    // 2. Overlapping requests abort earlier calls and ignore stale responses.
    const tracker = createIntakeRequestTracker();
    const first = tracker.begin();
    const second = tracker.begin();
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);
    expect(tracker.isCurrent(first.id)).toBe(false);
    expect(tracker.isCurrent(second.id)).toBe(true);

    // 3. Explicit cancel aborts the active call and invalidates it.
    tracker.cancel();
    expect(second.signal.aborted).toBe(true);
    expect(tracker.isCurrent(second.id)).toBe(false);
  });
});
