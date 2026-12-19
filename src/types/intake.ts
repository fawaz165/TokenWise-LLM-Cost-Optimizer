import type { ProviderId } from "@/types/pricing";
import type { QualityRequirement, TaskType } from "@/types/workload";

export type FieldProvenance = "explicit" | "inferred" | "missing";

export interface IntakeFieldMetadata {
  readonly source: FieldProvenance;
  readonly note: string | null;
}

export type DraftWorkloadFieldName =
  | "name"
  | "providerId"
  | "modelId"
  | "requestsPerMonth"
  | "avgInputTokens"
  | "avgOutputTokens"
  | "taskType"
  | "qualityRequirement"
  | "repeatedPrefixPercent"
  | "batchEligiblePercent";

export interface DraftWorkloadExtraction {
  readonly name: string | null;
  readonly providerId: ProviderId | null;
  readonly modelId: string | null;
  readonly requestsPerMonth: number | null;
  readonly avgInputTokens: number | null;
  readonly avgOutputTokens: number | null;
  readonly taskType: TaskType | null;
  readonly qualityRequirement: QualityRequirement | null;
  readonly repeatedPrefixPercent: number | null;
  readonly batchEligiblePercent: number | null;

  readonly suppliedFields: readonly DraftWorkloadFieldName[];
  readonly inferredFields: readonly DraftWorkloadFieldName[];
  readonly missingFields: readonly DraftWorkloadFieldName[];
  readonly ambiguousFields: readonly string[];
  readonly assumptions: readonly string[];
  readonly warnings: readonly string[];
  readonly unsupportedModelMention: string | null;
}

export interface IntakeExtractionPayload {
  readonly summary: string;
  readonly workloads: readonly DraftWorkloadExtraction[];
  readonly globalWarnings: readonly string[];
}

export interface IntakeUsageMetadata {
  readonly promptTokenCount: number;
  readonly candidatesTokenCount: number;
  readonly thoughtsTokenCount: number;
  readonly billableOutputTokenCount: number;
  readonly totalTokenCount: number;
  readonly model: string;
  readonly latencyMs: number;
}

export interface IntakeExtractionSuccess {
  readonly ok: true;
  readonly data: IntakeExtractionPayload;
  readonly usage: IntakeUsageMetadata;
}

export type IntakeErrorCode =
  | "MISSING_CONFIG"
  | "INVALID_CONFIG"
  | "INVALID_INPUT"
  | "INPUT_TOO_LARGE"
  | "RATE_LIMITED"
  | "BUDGET_EXCEEDED"
  | "BUDGET_HALTED"
  | "SECURITY_UNAVAILABLE"
  | "TIMEOUT"
  | "PROVIDER_ERROR"
  | "INVALID_OUTPUT"
  | "SERVICE_DISABLED";

export interface IntakeErrorPayload {
  readonly code: IntakeErrorCode;
  readonly message: string;
  readonly status: number;
  readonly retryAfterSeconds?: number;
}

export interface IntakeExtractionFailure {
  readonly ok: false;
  readonly error: IntakeErrorPayload;
}

export type IntakeExtractionResult =
  | IntakeExtractionSuccess
  | IntakeExtractionFailure;
