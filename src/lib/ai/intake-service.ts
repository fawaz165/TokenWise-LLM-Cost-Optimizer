import type { IntakeExtractionResult } from "@/types/intake";
import { loadIntakeConfig, type IntakeConfig } from "./config";
import { IntakeError, toSafeIntakeError } from "./errors";
import {
  type IntakeLlmClient,
} from "./gemini-client";
import { normalizeDecodedIntakePayload } from "./intake-normalization";
import {
  IntakeExtractionPayloadSchema,
  IntakeRequestSchema,
} from "./intake-schema";

export interface ExtractWorkloadsOptions {
  readonly description: unknown;
  readonly onUsage?: (usage: import("@/types/intake").IntakeUsageMetadata) => void;
  readonly client?: IntakeLlmClient;
  readonly config?: IntakeConfig;
  readonly signal?: AbortSignal;
}

/**
 * Validates user input, invokes the configured LLM client (mockable for tests),
 * and independently validates the returned JSON strictly against Zod before
 * returning draft workloads. Never performs cost calculations or mutations.
 */
export async function extractWorkloadsFromDescription(
  options: ExtractWorkloadsOptions,
): Promise<IntakeExtractionResult> {
  try {
    const config = options.config ?? loadIntakeConfig();

    const parsedInput = IntakeRequestSchema.safeParse({
      description: options.description,
    });
    if (!parsedInput.success) {
      return {
        ok: false,
        error: new IntakeError(
          "INVALID_INPUT",
          parsedInput.error.issues[0]?.message ??
            "Enter a valid workload description.",
          400,
        ).toSafePayload(),
      };
    }

    const description = parsedInput.data.description;
    if (description.length > config.maxInputChars) {
      return {
        ok: false,
        error: new IntakeError(
          "INPUT_TOO_LARGE",
          `Description exceeds the ${config.maxInputChars.toLocaleString(
            "en-US",
          )}-character limit.`,
          413,
        ).toSafePayload(),
      };
    }

    const client = options.client;
    if (!client) throw new IntakeError("SERVICE_DISABLED", "Live intake disabled.", 503);
    const rawResponse = await client.extractWorkloadDrafts({
      description,
      signal: options.signal,
    });

    options.onUsage?.(rawResponse.usage);
    let decodedJson: unknown;
    try {
      decodedJson = JSON.parse(rawResponse.text);
    } catch {
      return {
        ok: false,
        error: new IntakeError(
          "INVALID_OUTPUT",
          "AI extraction returned malformed JSON. You can still enter your workloads manually.",
          502,
        ).toSafePayload(),
      };
    }

    const normalizedJson = normalizeDecodedIntakePayload(decodedJson);
    const validatedPayload =
      IntakeExtractionPayloadSchema.safeParse(normalizedJson);
    if (!validatedPayload.success) {
      return {
        ok: false,
        error: new IntakeError(
          "INVALID_OUTPUT",
          "AI extraction returned data that did not match the required schema. You can still enter your workloads manually.",
          502,
        ).toSafePayload(),
      };
    }

    return {
      ok: true,
      data: validatedPayload.data,
      usage: rawResponse.usage,
    };
  } catch (err) {
    const safeError = toSafeIntakeError(err);
    return {
      ok: false,
      error: safeError.toSafePayload(),
    };
  }
}
