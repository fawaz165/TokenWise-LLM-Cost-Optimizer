import { z } from "zod";
import { getProviders, isValidProviderModelPair } from "@/lib/pricing/catalog";
import {
  MAX_REQUESTS_PER_MONTH,
  MAX_TOKENS_PER_REQUEST,
  MAX_WORKLOAD_NAME_LENGTH,
  MAX_WORKLOADS,
  QualityRequirementSchema,
  TaskTypeSchema,
} from "@/lib/validation/workload";
import { resolveCatalogModel } from "./intake-normalization";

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
 * Also enforces provenance consistency and catalog model membership.
 */
export const DraftWorkloadExtractionSchema = z
  .object({
    name: z.string().trim().max(MAX_WORKLOAD_NAME_LENGTH).nullable(),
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
  .strict()
  .superRefine((draft, ctx) => {
    const supplied = new Set(draft.suppliedFields);
    const missing = new Set(draft.missingFields);
    const inferred = new Set(draft.inferredFields);

    // 0. Reject duplicate provenance field names inside any provenance list.
    if (supplied.size !== draft.suppliedFields.length) {
      ctx.addIssue({
        code: "custom",
        path: ["suppliedFields"],
        message: "Provenance error: suppliedFields contains duplicate entries.",
      });
    }
    if (inferred.size !== draft.inferredFields.length) {
      ctx.addIssue({
        code: "custom",
        path: ["inferredFields"],
        message: "Provenance error: inferredFields contains duplicate entries.",
      });
    }
    if (missing.size !== draft.missingFields.length) {
      ctx.addIssue({
        code: "custom",
        path: ["missingFields"],
        message: "Provenance error: missingFields contains duplicate entries.",
      });
    }

    // 1. Pairwise disjointness: supplied, inferred, and missing cannot overlap.
    for (const field of supplied) {
      if (missing.has(field)) {
        ctx.addIssue({
          code: "custom",
          path: ["missingFields"],
          message: `Provenance conflict: field "${field}" cannot be both supplied and missing.`,
        });
      }
      if (inferred.has(field)) {
        ctx.addIssue({
          code: "custom",
          path: ["inferredFields"],
          message: `Provenance conflict: field "${field}" cannot be both supplied and inferred.`,
        });
      }
    }
    for (const field of inferred) {
      if (missing.has(field)) {
        ctx.addIssue({
          code: "custom",
          path: ["missingFields"],
          message: `Provenance conflict: field "${field}" cannot be both inferred and missing.`,
        });
      }
    }

    // 2. Null values must be listed in missingFields, and populated values
    // must be recorded in either suppliedFields or inferredFields.
    for (const field of DRAFT_WORKLOAD_FIELDS) {
      const value = draft[field];
      if (value === null) {
        if (!missing.has(field)) {
          ctx.addIssue({
            code: "custom",
            path: ["missingFields"],
            message: `Provenance mismatch: field "${field}" is null and must be listed in missingFields.`,
          });
        }
      } else {
        if (missing.has(field)) {
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: `Provenance conflict: field "${field}" is listed in missingFields but contains a non-null value.`,
          });
        }
        if (!supplied.has(field) && !inferred.has(field)) {
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: `Provenance mismatch: populated field "${field}" must be listed in suppliedFields or inferredFields.`,
          });
        }
      }
    }

    // 3. Reject unsafe integers / non-finite numeric values defensively.
    const numericFields = [
      "requestsPerMonth",
      "avgInputTokens",
      "avgOutputTokens",
    ] as const;
    for (const nf of numericFields) {
      const val = draft[nf];
      if (val !== null && (!Number.isFinite(val) || !Number.isSafeInteger(val))) {
        ctx.addIssue({
          code: "custom",
          path: [nf],
          message: `Field "${nf}" must be a safe finite integer.`,
        });
      }
    }

    // 4. Reject unknown models or provider/model mismatches when modelId is populated.
    if (draft.modelId !== null) {
      if (
        draft.providerId !== null &&
        !isValidProviderModelPair(draft.providerId, draft.modelId)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["modelId"],
          message: `Model "${draft.modelId}" does not match provider "${draft.providerId}" in the verified catalog.`,
        });
      } else {
        const resolved = resolveCatalogModel({
          providerId: draft.providerId,
          modelInput: draft.modelId,
        });
        if (resolved.status !== "resolved") {
          ctx.addIssue({
            code: "custom",
            path: ["modelId"],
            message: resolved.reason,
          });
        }
      }
    }
  });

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
