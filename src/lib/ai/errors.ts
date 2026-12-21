import type { IntakeErrorCode, IntakeErrorPayload } from "@/types/intake";

export class IntakeError extends Error {
  readonly code: IntakeErrorCode;
  readonly status: number;

  constructor(code: IntakeErrorCode, message: string, status: number) {
    super(message);
    this.name = "IntakeError";
    this.code = code;
    this.status = status;
  }

  toSafePayload(): IntakeErrorPayload {
    return {
      code: this.code,
      message: this.message,
      status: this.status,
    };
  }
}

export function isAbortLikeError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    error.name === "AbortError" ||
    error.name === "TimeoutError" ||
    error.message.toLowerCase().includes("aborted") ||
    error.message.toLowerCase().includes("timed out")
  );
}

export interface SafeUpstreamErrorInfo {
  readonly errorName: string;
  readonly upstreamStatus: number | null;
  readonly upstreamCode: string | null;
}

/**
 * Extracts strictly sanitized diagnostic metadata (error name, numeric HTTP
 * status, and uppercase RPC status token such as `INVALID_ARGUMENT`) without
 * ever emitting API keys, headers, raw upstream prose, or user prompts.
 */
export function extractSafeUpstreamErrorInfo(
  error: unknown,
): SafeUpstreamErrorInfo {
  const rawName = error instanceof Error ? error.name : typeof error;
  const errorName = /^[A-Za-z0-9_]{1,40}$/.test(rawName)
    ? rawName
    : "UnknownError";

  const rawStatus =
    typeof error === "object" && error !== null && "status" in error
      ? (error as { status?: unknown }).status
      : undefined;
  const upstreamStatus =
    typeof rawStatus === "number" &&
    Number.isInteger(rawStatus) &&
    rawStatus >= 100 &&
    rawStatus <= 599
      ? rawStatus
      : null;

  let upstreamCode: string | null = null;
  if (error instanceof Error && error.message.startsWith("{")) {
    try {
      const parsed = JSON.parse(error.message) as {
        error?: { status?: unknown };
      };
      const candidate = parsed?.error?.status;
      if (
        typeof candidate === "string" &&
        /^[A-Z0-9_]{2,40}$/.test(candidate)
      ) {
        upstreamCode = candidate;
      }
    } catch {
      // Ignore non-JSON error messages so arbitrary upstream text is never logged.
    }
  }

  return {
    errorName,
    upstreamStatus,
    upstreamCode,
  };
}

/**
 * Maps arbitrary thrown provider or runtime errors to safe, non-leaking
 * IntakeError instances without exposing raw keys, headers, or stack traces.
 */
export function toSafeIntakeError(error: unknown): IntakeError {
  if (error instanceof IntakeError) {
    return error;
  }
  if (isAbortLikeError(error)) {
    return new IntakeError(
      "TIMEOUT",
      "AI extraction timed out. You can still enter your workloads manually.",
      504,
    );
  }
  return new IntakeError(
    "PROVIDER_ERROR",
    "AI extraction is temporarily unavailable. You can still enter your workloads manually.",
    503,
  );
}
