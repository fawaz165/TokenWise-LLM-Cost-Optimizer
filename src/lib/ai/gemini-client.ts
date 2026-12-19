import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { IntakeUsageMetadata } from "@/types/intake";
import type { IntakeConfig } from "./config";
import { IntakeError, toSafeIntakeError } from "./errors";
import {
  buildIntakeSystemInstruction,
  buildIntakeUserPrompt,
} from "./intake-prompt";
import { buildGeminiIntakeJsonSchema } from "./intake-schema";

export interface RawLlmExtractionResponse {
  readonly text: string;
  readonly usage: IntakeUsageMetadata;
}

export interface IntakeLlmClient {
  extractWorkloadDrafts(params: {
    readonly description: string;
    readonly signal?: AbortSignal;
  }): Promise<RawLlmExtractionResponse>;
  /**
   * Optional exact provider token counter using the same systemInstruction and
   * contents as generation. Used before atomic budget reservation.
   */
  countInputTokens?(params: {
    readonly description: string;
    readonly signal?: AbortSignal;
  }): Promise<number>;
}

/**
 * Extracts Gemini token usage metadata without double-counting thinking tokens.
 * Per @google/genai docs, `totalTokenCount` already includes `thoughtsTokenCount`
 * and `candidatesTokenCount`. Billable output tokens = candidates + thoughts.
 */
export function normalizeGeminiUsageMetadata(
  raw:
    | {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        thoughtsTokenCount?: number;
        totalTokenCount?: number;
      }
    | undefined,
  model: string,
  latencyMs: number,
): IntakeUsageMetadata {
  const promptTokenCount = Math.max(0, raw?.promptTokenCount ?? 0);
  const candidatesTokenCount = Math.max(0, raw?.candidatesTokenCount ?? 0);
  const thoughtsTokenCount = Math.max(0, raw?.thoughtsTokenCount ?? 0);
  const billableOutputTokenCount = candidatesTokenCount + thoughtsTokenCount;
  const computedTotal = promptTokenCount + billableOutputTokenCount;
  const totalTokenCount = Math.max(
    computedTotal,
    Math.max(0, raw?.totalTokenCount ?? 0),
  );

  return {
    promptTokenCount,
    candidatesTokenCount,
    thoughtsTokenCount,
    billableOutputTokenCount,
    totalTokenCount,
    model,
    latencyMs: Math.max(0, Math.round(latencyMs)),
  };
}

/**
 * Server-only Google Gemini API client using @google/genai with bounded timeout,
 * zero automatic retries (`retryOptions.attempts = 1`), minimal thinking effort,
 * and strict structured JSON Schema output.
 */
export function createGeminiIntakeClient(
  config: IntakeConfig,
): IntakeLlmClient {
  if (typeof window !== "undefined") {
    throw new IntakeError(
      "SERVICE_DISABLED",
      "Gemini client can only run on the server.",
      500,
    );
  }

  const ai = new GoogleGenAI({
    apiKey: config.apiKey,
    httpOptions: {
      timeout: config.timeoutMs,
      retryOptions: {
        attempts: 1,
      },
    },
  });

  const responseJsonSchema = buildGeminiIntakeJsonSchema();
  const systemInstruction = buildIntakeSystemInstruction();

  return {
    async countInputTokens({ description, signal }) {
      try {
        const res = await ai.models.countTokens({
          model: config.model,
          contents: buildIntakeUserPrompt(description),
          config: {
            systemInstruction,
            abortSignal: signal,
          },
        });
        const count = res.totalTokens ?? 0;
        if (!Number.isFinite(count) || count <= 0) {
          throw new IntakeError(
            "SECURITY_UNAVAILABLE",
            "Unable to verify input token count before reservation.",
            503,
          );
        }
        return Math.ceil(count);
      } catch (err) {
        if (err instanceof IntakeError) throw err;
        throw toSafeIntakeError(err);
      }
    },

    async extractWorkloadDrafts({ description, signal }) {
      const controller = new AbortController();
      let timedOut = false;

      const onExternalAbort = () => controller.abort();
      if (signal) {
        if (signal.aborted) {
          controller.abort();
        } else {
          signal.addEventListener("abort", onExternalAbort, { once: true });
        }
      }

      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, config.timeoutMs);

      const startMs = Date.now();
      try {
        const response = await ai.models.generateContent({
          model: config.model,
          contents: buildIntakeUserPrompt(description),
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseJsonSchema,
            maxOutputTokens: config.maxOutputTokens,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MINIMAL,
              includeThoughts: false,
            },
            abortSignal: controller.signal,
          },
        });

        const text = response.text?.trim() ?? "";
        if (!text) {
          throw new IntakeError(
            "INVALID_OUTPUT",
            "AI extraction returned an empty response. You can still enter your workloads manually.",
            502,
          );
        }

        const usage = normalizeGeminiUsageMetadata(
          response.usageMetadata,
          config.model,
          Date.now() - startMs,
        );

        return { text, usage };
      } catch (err) {
        if (timedOut) {
          throw new IntakeError(
            "TIMEOUT",
            "AI extraction timed out. You can still enter your workloads manually.",
            504,
          );
        }
        throw toSafeIntakeError(err);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}
