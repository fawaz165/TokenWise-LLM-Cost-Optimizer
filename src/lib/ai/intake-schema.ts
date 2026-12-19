import { z } from "zod";
import { getProviders } from "@/lib/pricing/catalog";
import {
  MAX_REQUESTS_PER_MONTH,
  MAX_TOKENS_PER_REQUEST,
  MAX_WORKLOAD_NAME_LENGTH,
  MAX_WORKLOADS,
  QualityRequirementSchema,
  TaskTypeSchema,
} from "@/lib/validation/workload";

const providerIds = getProviders().map((provider) => provider.id);

export const DRAFT_WORKLOAD_FIELDS = [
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
] as const;

export const DraftWorkloadFieldNameSchema = z.enum(DRAFT_WORKLOAD_FIELDS);

/**
 * Strict draft extraction schema returned by Gemini.
 * Allows missing/unmentioned fields to remain `null` so the model never
 * fabricates request volumes, token counts, or exact model identifiers.
 */
export const DraftWorkloadExtractionSchema = z
  .object({
    name: z
      .string()
      .trim()
      .max(MAX_WORKLOAD_NAME_LENGTH)
      .nullable(),
    providerId: z.enum(providerIds).nullable(),
    modelId: z.string().trim().min(1).max(100).nullable(),
    requestsPerMonth: z
      .number()
      .int()
      .min(1)
      .max(MAX_REQUESTS_PER_MONTH)
      .nullable(),
    avgInputTokens: z
      .number()
      .int()
      .min(0)
      .max(MAX_TOKENS_PER_REQUEST)
      .nullable(),
    avgOutputTokens: z
      .number()
      .int()
      .min(0)
      .max(MAX_TOKENS_PER_REQUEST)
      .nullable(),
    taskType: TaskTypeSchema.nullable(),
    qualityRequirement: QualityRequirementSchema.nullable(),
    repeatedPrefixPercent: z.number().min(0).max(100).nullable(),
    batchEligiblePercent: z.number().min(0).max(100).nullable(),

    suppliedFields: z.array(DraftWorkloadFieldNameSchema).max(10),
    inferredFields: z.array(DraftWorkloadFieldNameSchema).max(10),
    missingFields: z.array(DraftWorkloadFieldNameSchema).max(10),
    ambiguousFields: z.array(z.string().trim().max(200)).max(10),
    assumptions: z.array(z.string().trim().max(300)).max(10),
    warnings: z.array(z.string().trim().max(300)).max(10),
    unsupportedModelMention: z.string().trim().max(120).nullable(),
  })
  .strict();

export const IntakeExtractionPayloadSchema = z
  .object({
    summary: z.string().trim().min(1).max(400),
    workloads: z.array(DraftWorkloadExtractionSchema).min(1).max(MAX_WORKLOADS),
    globalWarnings: z.array(z.string().trim().max(300)).max(10),
  })
  .strict();

export const IntakeRequestSchema = z
  .object({
    description: z.string().trim().min(1, "Enter a workload description."),
  })
  .strict();

/**
 * Generates standard JSON Schema for Gemini `responseJsonSchema`.
 * Strips `$schema` metadata header for broad structured-output compatibility.
 */
export function buildGeminiIntakeJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(IntakeExtractionPayloadSchema) as Record<
    string,
    unknown
  >;
  const cleaned = { ...schema };
  delete cleaned.$schema;
  return cleaned;
}
