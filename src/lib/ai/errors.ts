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
