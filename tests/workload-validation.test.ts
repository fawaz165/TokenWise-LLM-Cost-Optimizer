import { describe, expect, it } from "vitest";
import {
  CalculatorFormSchema,
  MAX_REQUESTS_PER_MONTH,
  MAX_TOKENS_PER_REQUEST,
  MAX_WORKLOAD_NAME_LENGTH,
  MAX_WORKLOADS,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  WorkloadListSchema,
  WorkloadSchema,
} from "@/lib/validation/workload";

function makeValidWorkload(overrides: Record<string, unknown> = {}) {
  return {
    id: "workload-1",
    name: "Customer support triage",
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 250_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 200,
    taskType: "classification_extraction",
    qualityRequirement: "good_enough",
    repeatedPrefixPercent: 60,
    batchEligiblePercent: 25,
    ...overrides,
  };
}

describe("Workload Zod validation", () => {
  it("accepts valid single and multi-workload payloads", () => {
    const first = makeValidWorkload();
    const second = makeValidWorkload({
      id: "workload-2",
      name: "PR code reviewer",
      providerId: "anthropic",
      modelId: "claude-sonnet-5-5",
      taskType: "code_generation",
      qualityRequirement: "must_stay_frontier",
    });

    expect(WorkloadSchema.safeParse(first).success).toBe(true);
    const result = CalculatorFormSchema.safeParse({
      workloads: [first, second],
    });
    expect(result.success).toBe(true);
  });

  it("rejects zero, negative, fractional, NaN, Infinity, and oversized request counts", () => {
    for (const invalidCount of [
      0,
      -5,
      12.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      MAX_REQUESTS_PER_MONTH + 1,
    ]) {
      const res = WorkloadSchema.safeParse(
        makeValidWorkload({ requestsPerMonth: invalidCount }),
      );
      expect(res.success).toBe(false);
    }
  });

  it("rejects negative token counts, oversized tokens, and zero input+output tokens", () => {
    expect(
      WorkloadSchema.safeParse(makeValidWorkload({ avgInputTokens: -1 }))
        .success,
    ).toBe(false);
    expect(
      WorkloadSchema.safeParse(makeValidWorkload({ avgOutputTokens: -10 }))
        .success,
    ).toBe(false);
    expect(
      WorkloadSchema.safeParse(
        makeValidWorkload({ avgInputTokens: MAX_TOKENS_PER_REQUEST + 1 }),
      ).success,
    ).toBe(false);

    const bothZero = WorkloadSchema.safeParse(
      makeValidWorkload({ avgInputTokens: 0, avgOutputTokens: 0 }),
    );
    expect(bothZero.success).toBe(false);

    // Zero input with positive output (or vice-versa) is allowed.
    expect(
      WorkloadSchema.safeParse(
        makeValidWorkload({ avgInputTokens: 0, avgOutputTokens: 150 }),
      ).success,
    ).toBe(true);
  });

  it("rejects percentages outside 0..100 or non-finite values", () => {
    for (const badPercent of [-0.1, 100.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(
        WorkloadSchema.safeParse(
          makeValidWorkload({ repeatedPrefixPercent: badPercent }),
        ).success,
      ).toBe(false);
      expect(
        WorkloadSchema.safeParse(
          makeValidWorkload({ batchEligiblePercent: badPercent }),
        ).success,
      ).toBe(false);
    }
  });

  it("rejects unknown providers, unknown models, and provider/model mismatches", () => {
    expect(
      WorkloadSchema.safeParse(makeValidWorkload({ providerId: "unknown" }))
        .success,
    ).toBe(false);

    expect(
      WorkloadSchema.safeParse(makeValidWorkload({ modelId: "fake-model" }))
        .success,
    ).toBe(false);

    const mismatch = WorkloadSchema.safeParse(
      makeValidWorkload({
        providerId: "openai",
        modelId: "claude-sonnet-5-5",
      }),
    );
    expect(mismatch.success).toBe(false);
  });

  it("rejects invalid task types and invalid quality requirements", () => {
    expect(
      WorkloadSchema.safeParse(makeValidWorkload({ taskType: "image_gen" }))
        .success,
    ).toBe(false);

    expect(
      WorkloadSchema.safeParse(
        makeValidWorkload({ qualityRequirement: "ultra_cheap" }),
      ).success,
    ).toBe(false);
  });

  it("accepts each supported task and quality option and the documented boundaries", () => {
    const workloads = Array.from({ length: MAX_WORKLOADS }, (_, index) =>
      makeValidWorkload({
        id: `boundary-${index}`,
        name: "A".repeat(MAX_WORKLOAD_NAME_LENGTH),
        requestsPerMonth: MAX_REQUESTS_PER_MONTH,
        avgInputTokens: MAX_TOKENS_PER_REQUEST,
        avgOutputTokens: MAX_TOKENS_PER_REQUEST,
        repeatedPrefixPercent: 100,
        batchEligiblePercent: 12.5,
        taskType: TASK_TYPES[index % TASK_TYPES.length],
        qualityRequirement: QUALITY_REQUIREMENTS[index % QUALITY_REQUIREMENTS.length],
      }),
    );
    expect(WorkloadListSchema.safeParse(workloads).success).toBe(true);
    expect(WorkloadSchema.safeParse(makeValidWorkload({
      name: "A".repeat(MAX_WORKLOAD_NAME_LENGTH + 1),
    })).success).toBe(false);
  });

  it("rejects duplicate workload IDs and lists exceeding MAX_WORKLOADS", () => {
    const duplicateList = WorkloadListSchema.safeParse([
      makeValidWorkload({ id: " dup-1 " }),
      makeValidWorkload({ id: "dup-1" }),
    ]);
    expect(duplicateList.success).toBe(false);

    const tooMany = Array.from({ length: MAX_WORKLOADS + 1 }, (_, i) =>
      makeValidWorkload({ id: `w-${i + 1}` }),
    );
    expect(WorkloadListSchema.safeParse(tooMany).success).toBe(false);
  });
});
