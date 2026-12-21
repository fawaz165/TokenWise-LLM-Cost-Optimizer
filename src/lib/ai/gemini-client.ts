import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { IntakeUsageMetadata } from "@/types/intake";
import { DEFAULT_GEMINI_MODEL, type IntakeConfig } from "./config";
import {
  extractSafeUpstreamErrorInfo,
  IntakeError,
  toSafeIntakeError,
} from "./errors";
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
        toolUsePromptTokenCount?: number;
      }
    | undefined,
  model: string,
  latencyMs: number,
): IntakeUsageMetadata {
  const promptTokenCount = raw?.promptTokenCount;
  const candidatesTokenCount = raw?.candidatesTokenCount ?? 0;
  const thoughtsTokenCount = raw?.thoughtsTokenCount ?? 0;
  const totalTokenCount = raw?.totalTokenCount;
  const billableOutputTokenCount = candidatesTokenCount + thoughtsTokenCount;
  if (
    !promptTokenCount || !totalTokenCount ||
    ![promptTokenCount, candidatesTokenCount, thoughtsTokenCount, totalTokenCount]
      .every((value) => Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647) ||
    totalTokenCount !== promptTokenCount + billableOutputTokenCount ||
    (raw?.toolUsePromptTokenCount ?? 0) !== 0
  ) {
    throw new IntakeError("INVALID_OUTPUT", "Unverified token usage.", 502);
  }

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

export interface GeminiIntakeClientOptions {
  readonly fetchImpl?: typeof fetch;
}

/**
 * Server-only Google Gemini API client using @google/genai with bounded timeout,
 * zero automatic retries (`retryOptions.attempts = 1`), minimal thinking effort,
 * and strict structured JSON Schema output.
 */
export function createGeminiIntakeClient(
  config: IntakeConfig,
  options: GeminiIntakeClientOptions = {},
): IntakeLlmClient {
  if (typeof window !== "undefined") {
    throw new IntakeError(
      "SERVICE_DISABLED",
      "Gemini client can only run on the server.",
      500,
    );
  }

  if (config.model !== DEFAULT_GEMINI_MODEL) {
    throw new IntakeError("INVALID_CONFIG", "Unsupported intake model.", 503);
  }
  const fetchFn = options.fetchImpl ?? fetch;
  const ai = new GoogleGenAI({
    apiKey: config.apiKey,
    httpOptions: {
      timeout: config.timeoutMs,
      retryOptions: {
        attempts: 1,
      },
      ...(options.fetchImpl ? { fetch: options.fetchImpl } : {}),
    },
  });

  const systemInstruction = {
    role: "user",
    parts: [{ text: buildIntakeSystemInstruction() }],
  };
  const contents = (description: string) => [
    { role: "user", parts: [{ text: buildIntakeUserPrompt(description) }] },
  ];
  const generationConfig = {
    responseMimeType: "application/json",
    responseJsonSchema: buildGeminiIntakeJsonSchema(),
    maxOutputTokens: config.maxOutputTokens,
    thinkingConfig: {
      thinkingLevel: ThinkingLevel.MINIMAL,
      includeThoughts: false,
    },
  };

  return {
    async countInputTokens({ description, signal }) {
      try {
        // The REST API accepts the full generation request including responseJsonSchema.
        const model = `models/${config.model}`;
        const timeout = AbortSignal.timeout(config.timeoutMs);
        const response = await fetchFn(
          `https://generativelanguage.googleapis.com/v1beta/${model}:countTokens`,
          {
            method: "POST",
            redirect: "error",
            headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey },
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
            body: JSON.stringify({
              generateContentRequest: {
                model, contents: contents(description), systemInstruction, generationConfig,
              },
            }),
          },
        );
        if (!response.ok) {
          const errText = await response.text().catch(() => "");
          console.error("[TokenWise AI]", {
            stage: "countTokens",
            model: config.model,
            ...extractSafeUpstreamErrorInfo(
              Object.assign(new Error(errText), {
                name: "HttpError",
                status: response.status,
              }),
            ),
          });
          throw new Error("Token count failed");
        }
        const { totalTokens } = await response.json();
        if (!Number.isSafeInteger(totalTokens) || totalTokens <= 0) {
          throw new IntakeError("SECURITY_UNAVAILABLE", "Invalid provider count.", 503);
        }
        return totalTokens;
      } catch (err) {
        if (err instanceof IntakeError) throw err;
        console.error("[TokenWise AI]", {
          stage: "countTokens",
          model: config.model,
          ...extractSafeUpstreamErrorInfo(err),
        });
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
          contents: contents(description),
          config: {
            systemInstruction,
            ...generationConfig,
            abortSignal: controller.signal,
          },
        });

        const text = response.text?.trim() ?? "";
        const usage = normalizeGeminiUsageMetadata(
          response.usageMetadata,
          config.model,
          Date.now() - startMs,
        );

        return { text, usage };
      } catch (err) {
        console.error("[TokenWise AI]", {
          stage: "generateContent",
          model: config.model,
          ...extractSafeUpstreamErrorInfo(err),
        });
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
