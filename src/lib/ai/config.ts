import { z } from "zod";
import { IntakeError } from "./errors";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_INTAKE_TIMEOUT_MS = 15_000;
export const DEFAULT_INTAKE_MAX_INPUT_CHARS = 4_000;
export const DEFAULT_INTAKE_MAX_OUTPUT_TOKENS = 4_096;
export const DEFAULT_INTAKE_RATE_LIMIT_REQUESTS = 5;
export const DEFAULT_INTAKE_RATE_LIMIT_WINDOW_SECONDS = 60;
export const DEFAULT_INTAKE_DAILY_BUDGET_USD = 5;

const IntakeEnvSchema = z.object({
  GEMINI_API_KEY: z.string().trim().min(1, "GEMINI_API_KEY is required."),
  GEMINI_MODEL: z.string().trim().min(1).default(DEFAULT_GEMINI_MODEL),
  INTAKE_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .max(60_000)
    .default(DEFAULT_INTAKE_TIMEOUT_MS),
  INTAKE_MAX_INPUT_CHARS: z.coerce
    .number()
    .int()
    .min(100)
    .max(20_000)
    .default(DEFAULT_INTAKE_MAX_INPUT_CHARS),
  INTAKE_MAX_OUTPUT_TOKENS: z.coerce
    .number()
    .int()
    .min(256)
    .max(16_384)
    .default(DEFAULT_INTAKE_MAX_OUTPUT_TOKENS),
  INTAKE_RATE_LIMIT_REQUESTS: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(DEFAULT_INTAKE_RATE_LIMIT_REQUESTS),
  INTAKE_RATE_LIMIT_WINDOW_SECONDS: z.coerce
    .number()
    .int()
    .min(10)
    .max(3_600)
    .default(DEFAULT_INTAKE_RATE_LIMIT_WINDOW_SECONDS),
  INTAKE_DAILY_BUDGET_USD: z.coerce
    .number()
    .finite()
    .positive()
    .max(100)
    .default(DEFAULT_INTAKE_DAILY_BUDGET_USD),
});

export interface IntakeConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly timeoutMs: number;
  readonly maxInputChars: number;
  readonly maxOutputTokens: number;
  readonly rateLimitRequests: number;
  readonly rateLimitWindowSeconds: number;
  readonly dailyBudgetUsd: number;
}

/**
 * Loads and validates server-only Gemini intake configuration.
 * Never returns or logs raw API key values inside error messages.
 */
export function loadIntakeConfig(
  env: Record<string, string | undefined> = process.env,
): IntakeConfig {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new IntakeError(
      "MISSING_CONFIG",
      "AI extraction is not configured on this server. You can still enter your workloads manually.",
      503,
    );
  }

  const parsed = IntakeEnvSchema.safeParse({
    GEMINI_API_KEY: apiKey,
    GEMINI_MODEL: env.GEMINI_MODEL || undefined,
    INTAKE_TIMEOUT_MS: env.INTAKE_TIMEOUT_MS || undefined,
    INTAKE_MAX_INPUT_CHARS: env.INTAKE_MAX_INPUT_CHARS || undefined,
    INTAKE_MAX_OUTPUT_TOKENS: env.INTAKE_MAX_OUTPUT_TOKENS || undefined,
    INTAKE_RATE_LIMIT_REQUESTS: env.INTAKE_RATE_LIMIT_REQUESTS || undefined,
    INTAKE_RATE_LIMIT_WINDOW_SECONDS:
      env.INTAKE_RATE_LIMIT_WINDOW_SECONDS || undefined,
    INTAKE_DAILY_BUDGET_USD: env.INTAKE_DAILY_BUDGET_USD || undefined,
  });

  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .filter(Boolean)
      .join(", ");
    throw new IntakeError(
      "INVALID_CONFIG",
      `AI extraction configuration is invalid (${fields || "env"}). You can still enter your workloads manually.`,
      503,
    );
  }

  return {
    apiKey: parsed.data.GEMINI_API_KEY,
    model: parsed.data.GEMINI_MODEL,
    timeoutMs: parsed.data.INTAKE_TIMEOUT_MS,
    maxInputChars: parsed.data.INTAKE_MAX_INPUT_CHARS,
    maxOutputTokens: parsed.data.INTAKE_MAX_OUTPUT_TOKENS,
    rateLimitRequests: parsed.data.INTAKE_RATE_LIMIT_REQUESTS,
    rateLimitWindowSeconds: parsed.data.INTAKE_RATE_LIMIT_WINDOW_SECONDS,
    dailyBudgetUsd: parsed.data.INTAKE_DAILY_BUDGET_USD,
  };
}
