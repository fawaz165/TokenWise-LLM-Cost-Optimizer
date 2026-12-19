import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { loadIntakeConfig, type IntakeConfig } from "@/lib/ai/config";
import { IntakeError } from "@/lib/ai/errors";
import {
  createGeminiIntakeClient,
  type IntakeLlmClient,
} from "@/lib/ai/gemini-client";
import { IntakeRequestSchema } from "@/lib/ai/intake-schema";
import { extractWorkloadsFromDescription } from "@/lib/ai/intake-service";
import {
  budgetUsdToPicoUsd,
  calculateActualCostPicoUsd,
  calculateMaxRequestCostPicoUsd,
  COUNT_TOKENS_SCHEMA_SAFETY_MARGIN,
  estimateConservativeInputTokens,
  getUtcBudgetDate,
  getVerifiedIntakeModelPricing,
} from "./billing-bounds";
import { readBoundedJsonBody } from "./body-reader";
import {
  extractTrustedClientIp,
  hashClientIdentifier,
} from "./client-ip";
import {
  isIntakeExplicitlyEnabled,
  loadSecurityConfig,
  type IntakeSecurityConfig,
} from "./config";
import {
  createSupabaseSecurityStore,
  type IntakeSecurityStore,
} from "./security-store";

export interface SecureIntakeDependencies {
  readonly env?: Record<string, string | undefined>;
  readonly securityConfig?: IntakeSecurityConfig;
  readonly intakeConfig?: IntakeConfig;
  readonly securityStore?: IntakeSecurityStore;
  readonly llmClient?: IntakeLlmClient;
  readonly nowFn?: () => Date;
  readonly requestIdFn?: () => string;
  /**
   * Test-only escape hatch allowing the conservative char-based bound when a
   * mocked client omits `countInputTokens`. Must never be set in production.
   */
  readonly allowEstimatedInputBoundForTests?: boolean;
}

function errorJson(
  code: string,
  message: string,
  status: number,
  extraHeaders?: Record<string, string>,
  retryAfterSeconds?: number,
) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        status,
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      },
    },
    {
      status,
      headers: extraHeaders,
    },
  );
}

/**
 * Enforces the complete Milestone 4 security pipeline for `POST /api/intake`:
 *   1. Explicit feature gate (`INTAKE_ENABLED=true`, else HTTP 503).
 *   2. Bounded request body streaming (`413` / `400`).
 *   3. Strict input schema validation (`400` / `413`).
 *   4. Trusted platform IP extraction + HMAC-SHA256 hashing.
 *   5. Persistent atomic per-IP rate limiting (`429 RATE_LIMITED` + `Retry-After`).
 *   6. Exact BigInt pico-USD max request cost calculation.
 *   7. Atomic UTC daily `$5` budget reservation (`429 BUDGET_EXCEEDED` / `BUDGET_HALTED`).
 *   8. Gemini extraction (`extractWorkloadsFromDescription`).
 *   9. Idempotent settlement (`settled` / `retained` / `overrun_halted`) keyed by `request_id`.
 *  10. Safe sanitized JSON response.
 *
 * Always fails closed when security controls are unavailable.
 */
export async function handleSecureIntakeRequest(
  request: Request,
  deps: SecureIntakeDependencies = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowFn = deps.nowFn ?? (() => new Date());
  const requestIdFn = deps.requestIdFn ?? (() => randomUUID());

  // 1. Explicit feature gate — stays disabled by default until credentials,
  // migrations, and billing bounds are verified.
  const enabled = deps.securityConfig
    ? deps.securityConfig.intakeEnabled
    : isIntakeExplicitlyEnabled(env);
  if (!enabled) {
    return errorJson(
      "SERVICE_DISABLED",
      "AI extraction is not enabled yet. Use the manual workload calculator while security controls are finalized.",
      503,
    );
  }

  // Load and validate security + intake configs (fail closed on missing/invalid config)
  let securityConfig: IntakeSecurityConfig;
  let intakeConfig: IntakeConfig;
  try {
    securityConfig = deps.securityConfig ?? loadSecurityConfig(env);
    intakeConfig = deps.intakeConfig ?? loadIntakeConfig(env);
  } catch (err) {
    if (err instanceof IntakeError) {
      return errorJson(err.code, err.message, err.status);
    }
    return errorJson(
      "MISSING_CONFIG",
      "AI extraction is temporarily unavailable due to incomplete server configuration.",
      503,
    );
  }

  // 2. Bounded request body read (never buffers unlimited input)
  let rawBody: unknown;
  try {
    rawBody = await readBoundedJsonBody(request, securityConfig.maxBodyBytes);
  } catch (err) {
    if (err instanceof IntakeError) {
      return errorJson(err.code, err.message, err.status);
    }
    return errorJson("INVALID_INPUT", "Invalid request body.", 400);
  }

  // 3. Strict input schema validation before touching database or Gemini
  const parsedInput = IntakeRequestSchema.safeParse(rawBody);
  if (!parsedInput.success) {
    return errorJson(
      "INVALID_INPUT",
      parsedInput.error.issues[0]?.message ?? "Enter a valid workload description.",
      400,
    );
  }
  const description = parsedInput.data.description;
  if (description.length > intakeConfig.maxInputChars) {
    return errorJson(
      "INPUT_TOO_LARGE",
      `Description exceeds the ${intakeConfig.maxInputChars.toLocaleString(
        "en-US",
      )}-character limit.`,
      413,
    );
  }

  // Enforce verified model pricing table before touching DB or Gemini
  let modelPricing;
  try {
    modelPricing = getVerifiedIntakeModelPricing(intakeConfig.model);
  } catch (err) {
    if (err instanceof IntakeError) {
      return errorJson(err.code, err.message, err.status);
    }
    return errorJson(
      "INVALID_CONFIG",
      "Configured intake model is not verified for budget enforcement.",
      503,
    );
  }

  // 4. Trusted client identification + HMAC hashing (raw IP never leaves memory)
  const clientIdentity = extractTrustedClientIp(request.headers, {
    trustCloudflareHeaders: securityConfig.trustCloudflareHeaders,
  });
  const clientKey = hashClientIdentifier(
    clientIdentity,
    securityConfig.ipHashSecret,
  );

  // Initialize persistent security store (never falls back to in-memory in production)
  const store =
    deps.securityStore ?? createSupabaseSecurityStore(securityConfig);

  // 5. Persistent atomic per-IP rate limiting BEFORE any paid call
  try {
    const rate = await store.consumeRateLimit({
      clientKey,
      limit: securityConfig.rateLimitRequests,
      windowSeconds: securityConfig.rateLimitWindowSeconds,
    });
    if (!rate.allowed) {
      return errorJson(
        "RATE_LIMITED",
        `Too many extraction requests. Please wait ${rate.retryAfterSeconds} seconds before trying again.`,
        429,
        { "Retry-After": String(rate.retryAfterSeconds) },
        rate.retryAfterSeconds,
      );
    }
  } catch (err) {
    if (err instanceof IntakeError) {
      return errorJson(err.code, err.message, err.status);
    }
    return errorJson(
      "SECURITY_UNAVAILABLE",
      "Security controls are temporarily unavailable. Use manual entry.",
      503,
    );
  }

  // 6. Exact provider token counting (with safety margin) or fail closed
  const llmClient = deps.llmClient ?? createGeminiIntakeClient(intakeConfig);
  let inputUpperBound: number;
  if (typeof llmClient.countInputTokens === "function") {
    try {
      const counted = await llmClient.countInputTokens({ description });
      inputUpperBound = counted + COUNT_TOKENS_SCHEMA_SAFETY_MARGIN;
    } catch (err) {
      if (err instanceof IntakeError) {
        return errorJson(err.code, err.message, err.status);
      }
      return errorJson(
        "SECURITY_UNAVAILABLE",
        "Unable to verify input token count before reservation.",
        503,
      );
    }
  } else if (deps.allowEstimatedInputBoundForTests) {
    inputUpperBound = estimateConservativeInputTokens(description.length);
  } else {
    return errorJson(
      "SECURITY_UNAVAILABLE",
      "Exact token counting is required before enabling paid requests.",
      503,
    );
  }

  const budgetDate = getUtcBudgetDate(nowFn());
  const requestId = requestIdFn();
  const capPicoUsd = budgetUsdToPicoUsd(securityConfig.dailyBudgetUsd);
  const reservePicoUsd = calculateMaxRequestCostPicoUsd({
    inputTokensUpperBound: inputUpperBound,
    maxOutputTokens: intakeConfig.maxOutputTokens,
    pricing: modelPricing,
  });

  // 7. Atomic UTC daily budget reservation
  try {
    const reservation = await store.reserveDailyBudget({
      requestId,
      budgetDate,
      reservePicoUsd,
      capPicoUsd,
      modelId: intakeConfig.model,
    });
    if (!reservation.granted) {
      if (reservation.reason === "budget_halted") {
        return errorJson(
          "BUDGET_HALTED",
          "Today's AI extraction budget has been halted for safety. Manual entry remains available.",
          429,
        );
      }
      if (reservation.reason === "duplicate_request") {
        return errorJson(
          "INVALID_INPUT",
          "Duplicate request detected. Please retry.",
          409,
        );
      }
      return errorJson(
        "BUDGET_EXCEEDED",
        "Today's AI extraction budget has been reached. Manual entry remains available.",
        429,
      );
    }
  } catch (err) {
    if (err instanceof IntakeError) {
      return errorJson(err.code, err.message, err.status);
    }
    return errorJson(
      "SECURITY_UNAVAILABLE",
      "Daily budget guard is temporarily unavailable. Use manual entry.",
      503,
    );
  }

  // 8. Invoke Gemini ONLY after rate limit & budget reservation succeed
  const extraction = await extractWorkloadsFromDescription({
    description,
    client: llmClient,
    config: intakeConfig,
  });

  // 9. Settle or conservatively retain reservation (idempotent, original budget_date)
  try {
    if (extraction.ok) {
      const actualPicoUsd = calculateActualCostPicoUsd(
        extraction.usage,
        modelPricing,
      );
      await store.settleDailyBudget({
        requestId,
        actualPicoUsd,
        outcome: "settled",
      });
    } else {
      // On timeout, provider error, or invalid output, billing status may be
      // uncertain — conservatively retain the full reservation so we never
      // release potentially billed funds back into the $5 cap.
      await store.settleDailyBudget({
        requestId,
        actualPicoUsd: null,
        outcome: "retained",
      });
    }
  } catch {
    // Settlement failure leaves the reservation conservatively locked in DB
    // (never releases funds silently), preventing overspending.
  }

  // 10. Return sanitized response
  if (!extraction.ok) {
    return errorJson(
      extraction.error.code,
      extraction.error.message,
      extraction.error.status,
    );
  }

  return NextResponse.json(
    {
      ok: true,
      data: extraction.data,
      usage: extraction.usage,
    },
    { status: 200 },
  );
}
