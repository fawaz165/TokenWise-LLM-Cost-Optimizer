import { randomBytes } from "node:crypto";
import { z } from "zod";
import { CalculatorAssumptionsSchema } from "@/lib/engine/calculator-runner";
import { WorkloadListSchema } from "@/lib/validation/workload";
import type { PortfolioOptimizationResult } from "@/types/optimization";

const EMAIL_IN_TEXT_REGEX = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/;

export function containsEmailAddress(text: string): boolean {
  return EMAIL_IN_TEXT_REGEX.test(text);
}

/**
 * 18 random bytes -> 24 base64url chars (144 bits of cryptographic entropy).
 * Non-guessable public report slug.
 */
export const SHARE_SLUG_REGEX = /^[A-Za-z0-9_-]{22,64}$/;

export function generateShareSlug(): string {
  return randomBytes(18).toString("base64url");
}

export const ShareSlugSchema = z
  .string()
  .trim()
  .regex(SHARE_SLUG_REGEX, "Invalid report identifier.");

export const PublicReportWorkloadSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((v) => !containsEmailAddress(v), {
        message: "Workload labels in public reports cannot contain email addresses.",
      }),
    taskType: z.string().trim().min(1).max(40),
    qualityRequirement: z.string().trim().min(1).max(40),
    originalModel: z.string().trim().min(1).max(100),
    recommendedModel: z.string().trim().min(1).max(100),
    baselineMonthlyCostUsd: z.number().finite().min(0),
    optimizedMonthlyCostUsd: z.number().finite().min(0),
    monthlySavingsUsd: z.number().finite().min(0),
    savingsPercentage: z.number().finite().min(0).max(100),
  })
  .strict();

export const PublicReportStrategySchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    monthlySavingsUsd: z.number().finite().min(0),
  })
  .strict();

/**
 * Strict allowlist snapshot for saved & publicly shareable reports.
 * Rejects any unexpected field (emails, raw prompts, IP addresses, API keys).
 */
export const PublicReportSnapshotSchema = z
  .object({
    baselineMonthlyCostUsd: z.number().finite().min(0),
    optimizedMonthlyCostUsd: z.number().finite().min(0),
    monthlySavingsUsd: z.number().finite().min(0),
    annualSavingsUsd: z.number().finite().min(0),
    savingsPercentage: z.number().finite().min(0).max(100),
    pricingVerifiedAt: z.string().trim().max(40).nullable(),
    workloads: z.array(PublicReportWorkloadSchema).min(1).max(10),
    strategies: z.array(PublicReportStrategySchema).max(10),
    committedCapacityDiscountUsd: z.number().finite().min(0),
    disclaimer: z.string().trim().min(1).max(300),
  })
  .strict();

export type PublicReportSnapshot = z.infer<typeof PublicReportSnapshotSchema>;

export const SaveReportRequestSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Enter a report title.")
      .max(120)
      .refine((v) => !containsEmailAddress(v), {
        message: "Report title cannot contain an email address.",
      }),
    isPublic: z.boolean().default(true),
    workloads: WorkloadListSchema,
    assumptions: CalculatorAssumptionsSchema.optional(),
  })
  .strict();

export type SaveReportRequest = z.infer<typeof SaveReportRequestSchema>;

export const SendReportEmailRequestSchema = z
  .object({
    toEmail: z
      .string()
      .trim()
      .min(1, "Enter a recipient email.")
      .max(254)
      .email("Enter a valid recipient email."),
    shareSlug: ShareSlugSchema,
  })
  .strict();

export type SendReportEmailRequest = z.infer<
  typeof SendReportEmailRequestSchema
>;

export interface SavedPublicReport {
  readonly shareSlug: string;
  readonly title: string;
  readonly workloadCount: number;
  readonly pricingVerifiedAt: string | null;
  readonly snapshot: PublicReportSnapshot;
  readonly createdAt: string;
}

function roundUsd(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

/**
 * Builds a minimal `PublicReportSnapshot` directly from a deterministic
 * `PortfolioOptimizationResult`. Replaces email-address patterns in workload
 * labels, though free-text names remain the caller's responsibility.
 */
export function buildPublicReportSnapshot(
  result: PortfolioOptimizationResult,
): PublicReportSnapshot {
  const sb = result.strategyBreakdown;
  return {
    baselineMonthlyCostUsd: roundUsd(result.baselineMonthlyCostUsd),
    optimizedMonthlyCostUsd: roundUsd(result.optimizedMonthlyCostUsd),
    monthlySavingsUsd: roundUsd(result.monthlySavingsUsd),
    annualSavingsUsd: roundUsd(result.annualSavingsUsd),
    savingsPercentage: Math.min(100, Math.max(0, result.savingsPercentage)),
    pricingVerifiedAt: result.pricingVerificationDates[0] ?? null,
    workloads: result.workloads.map((w, idx) => {
      const rawLabel =
        w.workloadName && w.workloadName.trim().length > 0
          ? w.workloadName.trim().slice(0, 100)
          : `Workload ${idx + 1}`;
      return {
        label: containsEmailAddress(rawLabel) ? `Workload ${idx + 1}` : rawLabel,
      taskType: w.taskType,
      qualityRequirement: w.qualityRequirement,
      originalModel: w.originalDisplayName,
      recommendedModel: w.primaryTargetDisplayName,
      baselineMonthlyCostUsd: roundUsd(w.baselineMonthlyCostUsd),
      optimizedMonthlyCostUsd: roundUsd(w.optimizedMonthlyCostUsd),
      monthlySavingsUsd: roundUsd(w.monthlySavingsUsd),
      savingsPercentage: Math.min(100, Math.max(0, w.savingsPercentage)),
      };
    }),
    strategies: [
      {
        label: "Model downgrade (verified)",
        monthlySavingsUsd: roundUsd(Number(sb.modelDowngradePicoUsd) / 1e12),
      },
      {
        label: "Multi-tier routing",
        monthlySavingsUsd: roundUsd(Number(sb.multiTierRoutingPicoUsd) / 1e12),
      },
      {
        label: "Prompt caching",
        monthlySavingsUsd: roundUsd(Number(sb.promptCachingPicoUsd) / 1e12),
      },
      {
        label: "Batch processing",
        monthlySavingsUsd: roundUsd(Number(sb.batchProcessingPicoUsd) / 1e12),
      },
      {
        label: "DeepSeek off-peak UTC",
        monthlySavingsUsd: roundUsd(Number(sb.deepseekOffPeakPicoUsd) / 1e12),
      },
    ],
    committedCapacityDiscountUsd: roundUsd(
      result.committedCapacityScenario.monthlyDiscountUsd,
    ),
    disclaimer:
      "Estimates use average token counts and verified catalog rates; evaluate models on real traffic before migrating.",
  };
}
