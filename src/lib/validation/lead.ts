import { z } from "zod";

export const MONTHLY_SPEND_BANDS = [
  "under_1k",
  "1k_to_10k",
  "10k_to_50k",
  "over_50k",
] as const;

export const LeadCaptureSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, "Enter your work email.")
      .max(254, "Email address is too long.")
      .email("Enter a valid email address."),
    company: z.string().trim().max(100, "Company name is too long.").optional(),
    monthlySpendBand: z.enum(MONTHLY_SPEND_BANDS).optional(),
    marketingConsent: z.boolean(),
    workloadCount: z.number().int().min(1).max(10),
    estimatedMonthlySavingsUsd: z.number().finite().min(0).max(1_000_000_000_000),
  })
  .strict();

export type LeadCaptureInput = z.infer<typeof LeadCaptureSchema>;
