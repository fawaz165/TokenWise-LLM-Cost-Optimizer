import { z } from "zod";
import { getProviders, isValidProviderModelPair } from "@/lib/pricing/catalog";

/**
 * Bounds keep browser drafts small and accommodate high-volume workloads.
 * The token limit is an input bound. Model context limits vary by catalog entry.
 */
export const MAX_WORKLOADS = 10;
export const MAX_REQUESTS_PER_MONTH = 1_000_000_000;
export const MAX_TOKENS_PER_REQUEST = 2_000_000;
export const MAX_WORKLOAD_NAME_LENGTH = 80;

const providerIds = getProviders().map((provider) => provider.id);

export const TASK_TYPES = [
  "chat",
  "classification_extraction",
  "summarisation",
  "code_generation",
  "rag_qa",
  "agentic_multi_step",
] as const;

export const QUALITY_REQUIREMENTS = [
  "must_stay_frontier",
  "good_enough",
  "cheapest_that_works",
] as const;

export const TaskTypeSchema = z.enum(TASK_TYPES);
export const QualityRequirementSchema = z.enum(QUALITY_REQUIREMENTS);

const boundedInteger = (fieldLabel: string, min: number, max: number) =>
  z
    .int({
      error: `${fieldLabel} must be a valid whole number.`,
    })
    .min(min, `${fieldLabel} must be at least ${min}.`)
    .max(max, `${fieldLabel} cannot exceed ${max.toLocaleString("en-US")}.`);

const percentageField = (fieldLabel: string) =>
  z
    .number({
      error: `${fieldLabel} must be a valid number between 0 and 100.`,
    })
    .min(0, `${fieldLabel} must be at least 0%.`)
    .max(100, `${fieldLabel} cannot exceed 100%.`);

export const WorkloadSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, "Workload ID is required.")
      .max(64, "Workload ID is too long."),
    name: z
      .string()
      .trim()
      .max(
        MAX_WORKLOAD_NAME_LENGTH,
        `Workload name cannot exceed ${MAX_WORKLOAD_NAME_LENGTH} characters.`,
      )
      .optional(),
    providerId: z.enum(providerIds, {
      error: "Selected provider is not in the catalog.",
    }),
    modelId: z.string().trim().min(1, "Select a model."),
    requestsPerMonth: boundedInteger(
      "Requests per month",
      1,
      MAX_REQUESTS_PER_MONTH,
    ),
    avgInputTokens: boundedInteger(
      "Average input tokens",
      0,
      MAX_TOKENS_PER_REQUEST,
    ),
    avgOutputTokens: boundedInteger(
      "Average output tokens",
      0,
      MAX_TOKENS_PER_REQUEST,
    ),
    taskType: TaskTypeSchema,
    qualityRequirement: QualityRequirementSchema,
    repeatedPrefixPercent: percentageField("Repeated input prefix percentage"),
    batchEligiblePercent: percentageField("Batch-eligible request percentage"),
  })
  .superRefine((workload, ctx) => {
    if (workload.avgInputTokens === 0 && workload.avgOutputTokens === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["avgInputTokens"],
        message: "Input and output tokens cannot both be 0.",
      });
      ctx.addIssue({
        code: "custom",
        path: ["avgOutputTokens"],
        message: "Input and output tokens cannot both be 0.",
      });
    }

    if (!isValidProviderModelPair(workload.providerId, workload.modelId)) {
      ctx.addIssue({
        code: "custom",
        path: ["modelId"],
        message:
          "Selected model does not belong to the chosen provider in the catalog.",
      });
    }
  });

export const WorkloadListSchema = z
  .array(WorkloadSchema)
  .min(1, "Add at least one workload to review.")
  .max(
    MAX_WORKLOADS,
    `You can enter up to ${MAX_WORKLOADS} workloads at a time.`,
  )
  .superRefine((workloads, ctx) => {
    const seenIds = new Set<string>();
    workloads.forEach((workload, index) => {
      if (seenIds.has(workload.id)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "id"],
          message: `Duplicate workload ID "${workload.id}". Every workload must have a unique ID.`,
        });
      }
      seenIds.add(workload.id);
    });
  });

export const CalculatorFormSchema = z.object({
  workloads: WorkloadListSchema,
});

export const TASK_TYPE_OPTIONS: readonly {
  value: z.infer<typeof TaskTypeSchema>;
  label: string;
  description: string;
}[] = [
  {
    value: "chat",
    label: "Chat / Conversational Assistant",
    description: "Multi-turn support, copilots, or interactive Q&A.",
  },
  {
    value: "classification_extraction",
    label: "Classification & Extraction",
    description: "Tagging, routing, sentiment, or structured JSON parsing.",
  },
  {
    value: "summarisation",
    label: "Summarisation",
    description: "Condensing transcripts, articles, threads, or documents.",
  },
  {
    value: "code_generation",
    label: "Code Generation",
    description: "Autocomplete, refactoring, test generation, or bug fixes.",
  },
  {
    value: "rag_qa",
    label: "RAG / Knowledge Q&A",
    description: "Grounded answers over retrieved docs or knowledge bases.",
  },
  {
    value: "agentic_multi_step",
    label: "Agentic / Multi-Step Workflows",
    description: "Autonomous tool loops, planning, or multi-file tasks.",
  },
] as const;

export const QUALITY_REQUIREMENT_OPTIONS: readonly {
  value: z.infer<typeof QualityRequirementSchema>;
  label: string;
  description: string;
}[] = [
  {
    value: "must_stay_frontier",
    label: "Must stay Frontier",
    description:
      "Highest accuracy required; optimize via caching, batching, or peer Frontier rates only.",
  },
  {
    value: "good_enough",
    label: "Good enough (Capable)",
    description:
      "Consider Capable-tier downgrades alongside caching and batching, subject to evals.",
  },
  {
    value: "cheapest_that_works",
    label: "Cheapest that works (Economy)",
    description:
      "Explore Economy-tier models first for maximum savings on constrained tasks.",
  },
] as const;
