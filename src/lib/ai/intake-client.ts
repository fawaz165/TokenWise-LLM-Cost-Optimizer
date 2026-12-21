import type {
  IntakeErrorPayload,
  IntakeExtractionResult,
} from "@/types/intake";

/**
 * Matches the server-side default `INTAKE_MAX_INPUT_CHARS` (4,000 characters).
 * Client-side checks improve UX; the server enforces the authoritative limit.
 */
export const INTAKE_CLIENT_MAX_INPUT_CHARS = 4_000;

export interface IntakeExampleDescription {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly description: string;
}

/**
 * Three synthetic illustrative descriptions using verified catalog model IDs.
 * Selecting an example only populates the textarea — it never auto-submits.
 */
export const INTAKE_EXAMPLE_DESCRIPTIONS: readonly IntakeExampleDescription[] = [
  {
    id: "example-a-support",
    label: "Example A — Customer support",
    subtitle: "Single complete workload (illustrative)",
    description:
      "We run a customer support chat assistant on Anthropic claude-sonnet-5-5 with 500,000 requests per month. Prompts average 1,200 input tokens and 200 output tokens. Roughly 60% of input tokens share the same repeated system instructions, 30% of requests can be processed overnight in batch, and quality must be good enough (capable).",
  },
  {
    id: "example-b-multi",
    label: "Example B — Multiple workloads",
    subtitle: "Two providers & task types (illustrative)",
    description:
      "1) Customer support triage using OpenAI gpt-6.3-astra: 1,000,000 requests/month, 1,000 input tokens, 150 output tokens, cheapest quality that works, 70% repeated prefix, 40% batch eligible.\n2) Legal document summarization using Google gemini-4-carbon: 120,000 requests/month, 8,000 input tokens, 600 output tokens, must stay frontier quality, 20% repeated prefix, 50% batch eligible.",
  },
  {
    id: "example-c-incomplete",
    label: "Example C — Incomplete workload",
    subtitle: "Ambiguous model & missing tokens (illustrative)",
    description:
      "We use Claude Sonnet for classifying support tickets and process about 10,000 requests per day. I'm not sure of our average input or output tokens yet.",
  },
] as const;

export function formatIntakeErrorMessage(
  error: Pick<
    IntakeErrorPayload,
    "code" | "status" | "message" | "retryAfterSeconds"
  >,
): string {
  if (error.code === "SECURITY_UNAVAILABLE") {
    return "AI extraction security controls are temporarily unavailable. Please try again shortly or use manual entry.";
  }
  if (error.code === "MISSING_CONFIG" || error.code === "INVALID_CONFIG") {
    return "AI extraction is temporarily unavailable because server configuration is incomplete. You can still calculate savings using manual entry.";
  }
  if (error.code === "SERVICE_DISABLED") {
    return "AI extraction is temporarily unavailable because live intake is disabled on this deployment. You can still calculate savings using manual entry.";
  }
  if (
    error.code === "BUDGET_EXCEEDED" ||
    error.code === "BUDGET_HALTED" ||
    error.message.toLowerCase().includes("budget")
  ) {
    return "Today's AI extraction budget has been reached. Manual entry remains available.";
  }
  if (error.code === "RATE_LIMITED" || error.status === 429) {
    const waitHint =
      typeof error.retryAfterSeconds === "number" &&
      error.retryAfterSeconds > 0
        ? ` Please wait ${error.retryAfterSeconds} second${
            error.retryAfterSeconds === 1 ? "" : "s"
          } before trying again`
        : " Please wait a moment";
    return `Too many extraction requests right now.${waitHint}, or continue with manual entry.`;
  }
  if (error.code === "INPUT_TOO_LARGE" || error.status === 413) {
    return `Your description exceeds the ${INTAKE_CLIENT_MAX_INPUT_CHARS.toLocaleString(
      "en-US",
    )}-character limit. Shorten the description or enter workloads manually.`;
  }
  if (error.code === "INVALID_INPUT" || error.status === 400) {
    return "Enter a clear workload description before extracting, or switch to manual entry.";
  }
  if (error.code === "TIMEOUT" || error.status === 504) {
    return "AI extraction timed out before finishing. Try again or continue with manual entry.";
  }
  if (error.code === "INVALID_OUTPUT" || error.status === 502) {
    return "AI extraction returned an incomplete or unexpected response. Try again or enter workloads manually.";
  }
  if (error.code === "PROVIDER_ERROR" || error.status === 503) {
    return "AI extraction is temporarily unavailable due to an upstream provider error. You can still calculate savings using manual entry.";
  }
  return "AI extraction could not be completed right now. You can still calculate savings using manual entry.";
}

export type IntakeFetchFn = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface RequestWorkloadExtractionOptions {
  readonly description: string;
  readonly signal?: AbortSignal;
  readonly fetchImpl?: IntakeFetchFn;
}

/**
 * Client-safe adapter for `POST /api/intake`.
 * Never imports `@google/genai`, server-only modules, or credentials.
 */
export async function requestWorkloadExtraction(
  options: RequestWorkloadExtractionOptions,
): Promise<IntakeExtractionResult> {
  const trimmed = options.description.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: {
        code: "INVALID_INPUT",
        message: "Enter a workload description before extracting.",
        status: 400,
      },
    };
  }
  if (trimmed.length > INTAKE_CLIENT_MAX_INPUT_CHARS) {
    return {
      ok: false,
      error: {
        code: "INPUT_TOO_LARGE",
        message: `Description exceeds the ${INTAKE_CLIENT_MAX_INPUT_CHARS.toLocaleString(
          "en-US",
        )}-character limit.`,
        status: 413,
      },
    };
  }

  const fetchFn = options.fetchImpl ?? fetch;

  let response: Response;
  try {
    response = await fetchFn("/api/intake", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ description: trimmed }),
      signal: options.signal,
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "AbortError" || options.signal?.aborted)
    ) {
      return {
        ok: false,
        error: {
          code: "TIMEOUT",
          message: "Extraction request was cancelled.",
          status: 504,
        },
      };
    }
    return {
      ok: false,
      error: {
        code: "PROVIDER_ERROR",
        message:
          "Network error while contacting the extraction service. Manual entry remains available.",
        status: 503,
      },
    };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return {
      ok: false,
      error: {
        code: "INVALID_OUTPUT",
        message:
          "Received an unreadable response from the extraction service. Manual entry remains available.",
        status: response.status || 502,
      },
    };
  }

  if (typeof body !== "object" || body === null) {
    return {
      ok: false,
      error: {
        code: "INVALID_OUTPUT",
        message:
          "Received an unexpected response format. Manual entry remains available.",
        status: response.status || 502,
      },
    };
  }

  const record = body as Record<string, unknown>;
  if (!response.ok || record.ok === false) {
    const errObj =
      typeof record.error === "object" && record.error !== null
        ? (record.error as Record<string, unknown>)
        : {};
    const code =
      typeof errObj.code === "string" ? errObj.code : "PROVIDER_ERROR";
    const status =
      typeof errObj.status === "number" ? errObj.status : response.status || 503;
    const message =
      typeof errObj.message === "string"
        ? errObj.message
        : "AI extraction is temporarily unavailable.";

    const retryAfterHeader = response.headers.get("retry-after");
    const parsedRetryAfter =
      typeof errObj.retryAfterSeconds === "number"
        ? errObj.retryAfterSeconds
        : retryAfterHeader && /^\d+$/.test(retryAfterHeader.trim())
          ? Number(retryAfterHeader.trim())
          : undefined;

    return {
      ok: false,
      error: {
        code: code as IntakeErrorPayload["code"],
        status,
        ...(parsedRetryAfter !== undefined
          ? { retryAfterSeconds: parsedRetryAfter }
          : {}),
        message: formatIntakeErrorMessage({
          code: code as IntakeErrorPayload["code"],
          status,
          message,
          retryAfterSeconds: parsedRetryAfter,
        }),
      },
    };
  }

  const { IntakeExtractionPayloadSchema } = await import(
    "@/lib/ai/intake-schema"
  );
  const parsedPayload = IntakeExtractionPayloadSchema.safeParse(record.data);
  if (!parsedPayload.success) {
    return {
      ok: false,
      error: {
        code: "INVALID_OUTPUT",
        message:
          "AI extraction returned data that failed client-side validation. Manual entry remains available.",
        status: 502,
      },
    };
  }

  const usageObj =
    typeof record.usage === "object" && record.usage !== null
      ? (record.usage as Record<string, unknown>)
      : {};

  return {
    ok: true,
    data: parsedPayload.data,
    usage: {
      promptTokenCount:
        typeof usageObj.promptTokenCount === "number"
          ? usageObj.promptTokenCount
          : 0,
      candidatesTokenCount:
        typeof usageObj.candidatesTokenCount === "number"
          ? usageObj.candidatesTokenCount
          : 0,
      thoughtsTokenCount:
        typeof usageObj.thoughtsTokenCount === "number"
          ? usageObj.thoughtsTokenCount
          : 0,
      billableOutputTokenCount:
        typeof usageObj.billableOutputTokenCount === "number"
          ? usageObj.billableOutputTokenCount
          : 0,
      totalTokenCount:
        typeof usageObj.totalTokenCount === "number"
          ? usageObj.totalTokenCount
          : 0,
      model: typeof usageObj.model === "string" ? usageObj.model : "unknown",
      latencyMs:
        typeof usageObj.latencyMs === "number" ? usageObj.latencyMs : 0,
    },
  };
}
