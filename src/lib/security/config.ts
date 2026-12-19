import { z } from "zod";
import { IntakeError } from "@/lib/ai/errors";

export const HARD_DAILY_BUDGET_CAP_USD = 5;
export const DEFAULT_RATE_LIMIT_REQUESTS = 5;
export const DEFAULT_RATE_LIMIT_WINDOW_SECONDS = 60;
export const DEFAULT_MAX_BODY_BYTES = 16_384; // 16 KiB bound for JSON wrapper + 4,000-char description
export const DEFAULT_DB_TIMEOUT_MS = 5_000;

const SecurityEnvSchema = z.object({
  INTAKE_ENABLED: z.enum(["true", "false"]).optional().default("false"),
  SUPABASE_URL: z.string().url("SUPABASE_URL must be a valid URL.").optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10).optional(),
  INTAKE_IP_HASH_SECRET: z
    .string()
    .min(16, "INTAKE_IP_HASH_SECRET must be at least 16 characters.")
    .optional(),
  INTAKE_RATE_LIMIT_REQUESTS: z.coerce
    .number()
    .int()
    .min(1)
    .max(60)
    .default(DEFAULT_RATE_LIMIT_REQUESTS),
  INTAKE_RATE_LIMIT_WINDOW_SECONDS: z.coerce
    .number()
    .int()
    .min(10)
    .max(3_600)
    .default(DEFAULT_RATE_LIMIT_WINDOW_SECONDS),
  INTAKE_DAILY_BUDGET_USD: z.coerce
    .number()
    .positive()
    .max(
      HARD_DAILY_BUDGET_CAP_USD,
      `INTAKE_DAILY_BUDGET_USD cannot exceed $${HARD_DAILY_BUDGET_CAP_USD}.`,
    )
    .default(HARD_DAILY_BUDGET_CAP_USD),
  TRUST_CLOUDFLARE_HEADERS: z.enum(["true", "false"]).optional().default("false"),
});

export interface IntakeSecurityConfig {
  readonly intakeEnabled: boolean;
  readonly supabaseUrl: string;
  readonly supabaseServiceRoleKey: string;
  readonly ipHashSecret: string;
  readonly rateLimitRequests: number;
  readonly rateLimitWindowSeconds: number;
  readonly dailyBudgetUsd: number;
  readonly maxBodyBytes: number;
  readonly dbTimeoutMs: number;
  readonly trustCloudflareHeaders?: boolean;
}

/**
 * Parses and validates server-only security configuration.
 * Never leaks secrets in thrown error messages.
 * Rejects any daily budget above the assignment's hard $5 ceiling.
 */
export function loadSecurityConfig(
  env: Record<string, string | undefined> = process.env,
): IntakeSecurityConfig {
  const parsed = SecurityEnvSchema.safeParse(env);
  if (!parsed.success) {
    const fieldSummary = parsed.error.issues
      .map((i) => `${i.path.join(".") || "env"}: ${i.message}`)
      .join("; ");
    throw new IntakeError(
      "INVALID_CONFIG",
      `Security configuration is invalid (${fieldSummary}).`,
      503,
    );
  }

  const data = parsed.data;
  const intakeEnabled = data.INTAKE_ENABLED === "true";

  if (!data.SUPABASE_URL || !data.SUPABASE_SERVICE_ROLE_KEY) {
    throw new IntakeError(
      "MISSING_CONFIG",
      "Supabase security store credentials are not configured.",
      503,
    );
  }
  if (!data.INTAKE_IP_HASH_SECRET) {
    throw new IntakeError(
      "MISSING_CONFIG",
      "INTAKE_IP_HASH_SECRET is not configured.",
      503,
    );
  }

  return {
    intakeEnabled,
    supabaseUrl: data.SUPABASE_URL,
    supabaseServiceRoleKey: data.SUPABASE_SERVICE_ROLE_KEY,
    ipHashSecret: data.INTAKE_IP_HASH_SECRET,
    rateLimitRequests: data.INTAKE_RATE_LIMIT_REQUESTS,
    rateLimitWindowSeconds: data.INTAKE_RATE_LIMIT_WINDOW_SECONDS,
    dailyBudgetUsd: data.INTAKE_DAILY_BUDGET_USD,
    maxBodyBytes: DEFAULT_MAX_BODY_BYTES,
    dbTimeoutMs: DEFAULT_DB_TIMEOUT_MS,
    trustCloudflareHeaders: data.TRUST_CLOUDFLARE_HEADERS === "true",
  };
}

export function isIntakeExplicitlyEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.INTAKE_ENABLED === "true";
}
