import {
  getAllModels,
  getModelById,
  isValidProviderModelPair,
} from "@/lib/pricing/catalog";
import {
  MAX_REQUESTS_PER_MONTH,
  WorkloadSchema,
} from "@/lib/validation/workload";
import type { DraftWorkloadExtraction } from "@/types/intake";
import type { ProviderId } from "@/types/pricing";
import type { Workload } from "@/types/workload";

export type QuantityParseResult =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly reason: string };

export type VolumeConversionResult =
  | {
      readonly ok: true;
      readonly requestsPerMonth: number;
      readonly assumption: string | null;
      readonly isEstimated: boolean;
    }
  | { readonly ok: false; readonly reason: string };

export type ModelResolutionResult =
  | {
      readonly status: "resolved";
      readonly providerId: ProviderId;
      readonly modelId: string;
      readonly displayName: string;
    }
  | {
      readonly status: "ambiguous";
      readonly reason: string;
    }
  | {
      readonly status: "mismatch";
      readonly reason: string;
    }
  | {
      readonly status: "unsupported";
      readonly unsupportedModelMention: string;
      readonly reason: string;
    }
  | {
      readonly status: "missing";
      readonly reason: string;
    };

/**
 * Explicitly maintained, unambiguous aliases mapped to canonical catalog pairs.
 * Uncontrolled fuzzy matching is intentionally prohibited.
 */
const UNAMBIGUOUS_MODEL_ALIASES: Record<
  string,
  { readonly providerId: ProviderId; readonly modelId: string }
> = {
  "claude opus 5.5": { providerId: "anthropic", modelId: "claude-opus-5-5" },
  "claude sonnet 5.5": {
    providerId: "anthropic",
    modelId: "claude-sonnet-5-5",
  },
  "claude haiku 5.5": { providerId: "anthropic", modelId: "claude-haiku-5-5" },
  "gpt-6.3 astra": { providerId: "openai", modelId: "gpt-6.3-astra" },
  "gpt 6.3 astra": { providerId: "openai", modelId: "gpt-6.3-astra" },
  "gpt-6.2 sol": { providerId: "openai", modelId: "gpt-6.2-sol" },
  "gpt 6.2 sol": { providerId: "openai", modelId: "gpt-6.2-sol" },
  "gpt-6.1 terra": { providerId: "openai", modelId: "gpt-6.1-terra" },
  "gpt 6.1 terra": { providerId: "openai", modelId: "gpt-6.1-terra" },
  "gpt-6 luna": { providerId: "openai", modelId: "gpt-6-luna" },
  "gpt 6 luna": { providerId: "openai", modelId: "gpt-6-luna" },
  "gemini 4 carbon": { providerId: "google", modelId: "gemini-4-carbon" },
  "gemini 4 neon": { providerId: "google", modelId: "gemini-4-neon" },
  "gemini 4 hydrogen": { providerId: "google", modelId: "gemini-4-hydrogen" },
  "gemini 3.5 flash lite": {
    providerId: "google",
    modelId: "gemini-3.5-flash-lite",
  },
  "gemini 3.5 flash-lite": {
    providerId: "google",
    modelId: "gemini-3.5-flash-lite",
  },
  "mistral large 4": { providerId: "mistral", modelId: "mistral-large-latest" },
  "mistral small 4": { providerId: "mistral", modelId: "mistral-small-latest" },
  "deepseek v4 pro": { providerId: "deepseek", modelId: "deepseek-v4-pro" },
  "deepseek v4.1 flash": { providerId: "deepseek", modelId: "deepseek-flash" },
};

const AMBIGUOUS_FAMILY_NAMES = new Set([
  "claude",
  "claude opus",
  "claude sonnet",
  "claude haiku",
  "sonnet",
  "opus",
  "haiku",
  "gpt",
  "gpt-6",
  "openai",
  "gemini",
  "gemini 4",
  "gemini flash",
  "mistral",
  "ministral",
  "deepseek",
  "groq",
  "qwen",
  "llama",
]);

/**
 * Parses unambiguous quantity shorthands such as "500k", "2 million", "1.5m",
 * "1,200", "60 percent", or "30%". Rejects negatives, unsafe integers, and
 * ambiguous ranges/expressions.
 */
export function parseQuantityShorthand(raw: string): QuantityParseResult {
  const cleaned = raw.trim().toLowerCase().replace(/,/g, "");
  if (!cleaned) {
    return { ok: false, reason: "Quantity is empty." };
  }
  if (cleaned.startsWith("-")) {
    return { ok: false, reason: "Negative quantities are not allowed." };
  }

  // Range / approximation words that should not be guessed silently
  if (
    /\b(or|to|between|several|many|few|roughly)\b/.test(cleaned) ||
    /^\d+\s*-\s*\d+$/.test(cleaned)
  ) {
    return {
      ok: false,
      reason: `Ambiguous quantity expression "${raw.trim()}" requires user confirmation.`,
    };
  }

  const pctMatch = /^(\d+(?:\.\d+)?)\s*(?:%|percent)$/.exec(cleaned);
  if (pctMatch) {
    const val = Number(pctMatch[1]);
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      return {
        ok: false,
        reason: `Percentage "${raw.trim()}" must be between 0 and 100.`,
      };
    }
    return { ok: true, value: val };
  }

  const numMatch =
    /^(\d+(?:\.\d+)?)\s*(k|thousand|m|million|b|billion)?$/.exec(cleaned);
  if (!numMatch) {
    return {
      ok: false,
      reason: `Unsupported quantity format "${raw.trim()}".`,
    };
  }

  const base = Number(numMatch[1]);
  const suffix = numMatch[2];
  let multiplier = 1;
  if (suffix === "k" || suffix === "thousand") {
    multiplier = 1_000;
  } else if (suffix === "m" || suffix === "million") {
    multiplier = 1_000_000;
  } else if (suffix === "b" || suffix === "billion") {
    multiplier = 1_000_000_000;
  }

  const result = base * multiplier;
  if (!Number.isFinite(result) || !Number.isSafeInteger(result)) {
    return {
      ok: false,
      reason: `Quantity "${raw.trim()}" does not resolve to a safe integer.`,
    };
  }
  return { ok: true, value: result };
}

/**
 * Converts daily or weekly request volumes to monthly volumes with explicit
 * disclosed assumptions. Rejects negative, unsafe, or out-of-range counts.
 */
export function convertTimeBasedVolumeToMonthly(
  amount: number,
  period: "day" | "week" | "month",
): VolumeConversionResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      reason: "Request volume must be a positive finite number.",
    };
  }

  let monthly: number;
  let assumption: string | null = null;
  let isEstimated = false;

  if (period === "month") {
    monthly = amount;
  } else if (period === "day") {
    monthly = Math.round(amount * 30);
    assumption =
      "Converted from daily volume using a 30-day month assumption.";
    isEstimated = true;
  } else {
    monthly = Math.round((amount * 52) / 12);
    assumption =
      "Converted from weekly volume using a 52/12 weeks-per-month assumption.";
    isEstimated = true;
  }

  if (
    !Number.isSafeInteger(monthly) ||
    monthly < 1 ||
    monthly > MAX_REQUESTS_PER_MONTH
  ) {
    return {
      ok: false,
      reason: `Converted monthly volume (${monthly}) exceeds supported limits (1 to ${MAX_REQUESTS_PER_MONTH.toLocaleString(
        "en-US",
      )}).`,
    };
  }

  return {
    ok: true,
    requestsPerMonth: monthly,
    assumption,
    isEstimated,
  };
}

/**
 * Deterministically resolves a provider/model reference against the pricing
 * catalog using exact ID, exact display name, case-insensitive match, or
 * explicit alias allowlist only. Never silently substitutes unknown models.
 */
export function resolveCatalogModel(params: {
  readonly providerId?: ProviderId | null;
  readonly modelInput?: string | null;
}): ModelResolutionResult {
  const rawInput = params.modelInput?.trim() ?? "";
  if (!rawInput) {
    return {
      status: "missing",
      reason: "Model identifier is missing and requires user selection.",
    };
  }

  const normalized = rawInput.toLowerCase();
  if (AMBIGUOUS_FAMILY_NAMES.has(normalized)) {
    return {
      status: "ambiguous",
      reason: `Model reference "${rawInput}" is ambiguous without an exact version or catalog ID; please select a specific model.`,
    };
  }

  // Exact ID / displayName lookup (case-insensitive)
  const exactMatch = getAllModels().find(
    (m) =>
      m.modelId.toLowerCase() === normalized ||
      m.displayName.toLowerCase() === normalized,
  );
  if (exactMatch) {
    if (params.providerId && params.providerId !== exactMatch.providerId) {
      return {
        status: "mismatch",
        reason: `Model "${exactMatch.displayName}" belongs to "${exactMatch.providerId}", not "${params.providerId}".`,
      };
    }
    return {
      status: "resolved",
      providerId: exactMatch.providerId,
      modelId: exactMatch.modelId,
      displayName: exactMatch.displayName,
    };
  }

  // Explicit unambiguous alias lookup
  const alias = UNAMBIGUOUS_MODEL_ALIASES[normalized];
  if (alias) {
    const aliasModel = getModelById(alias.providerId, alias.modelId);
    if (aliasModel) {
      if (params.providerId && params.providerId !== aliasModel.providerId) {
        return {
          status: "mismatch",
          reason: `Model "${aliasModel.displayName}" belongs to "${aliasModel.providerId}", not "${params.providerId}".`,
        };
      }
      return {
        status: "resolved",
        providerId: aliasModel.providerId,
        modelId: aliasModel.modelId,
        displayName: aliasModel.displayName,
      };
    }
  }

  return {
    status: "unsupported",
    unsupportedModelMention: rawInput,
    reason: `Model "${rawInput}" is not in TokenWise's verified 21-model pricing catalog.`,
  };
}

export type DraftConversionResult =
  | { readonly ok: true; readonly workload: Workload }
  | {
      readonly ok: false;
      readonly missingOrInvalidFields: readonly string[];
      readonly messages: readonly string[];
    };

/**
 * Strictly converts a completed, user-confirmed DraftWorkloadExtraction into
 * a canonical Workload validated against the existing WorkloadSchema.
 * Incomplete drafts are always rejected at this boundary.
 */
export function convertDraftToWorkload(
  draft: DraftWorkloadExtraction,
  id: string,
): DraftConversionResult {
  const missing: string[] = [];
  if (draft.providerId === null) missing.push("providerId");
  if (draft.modelId === null) missing.push("modelId");
  if (draft.requestsPerMonth === null) missing.push("requestsPerMonth");
  if (draft.avgInputTokens === null) missing.push("avgInputTokens");
  if (draft.avgOutputTokens === null) missing.push("avgOutputTokens");
  if (draft.taskType === null) missing.push("taskType");
  if (draft.qualityRequirement === null) missing.push("qualityRequirement");
  if (draft.repeatedPrefixPercent === null)
    missing.push("repeatedPrefixPercent");
  if (draft.batchEligiblePercent === null) missing.push("batchEligiblePercent");

  if (missing.length > 0) {
    return {
      ok: false,
      missingOrInvalidFields: missing,
      messages: [
        `Draft is incomplete; complete required fields before calculating: ${missing.join(
          ", ",
        )}.`,
      ],
    };
  }

  if (!isValidProviderModelPair(draft.providerId!, draft.modelId!)) {
    return {
      ok: false,
      missingOrInvalidFields: ["modelId"],
      messages: [
        `Model "${draft.modelId}" does not belong to provider "${draft.providerId}" in the verified catalog.`,
      ],
    };
  }

  const parsed = WorkloadSchema.safeParse({
    id,
    ...(draft.name ? { name: draft.name } : {}),
    providerId: draft.providerId,
    modelId: draft.modelId,
    requestsPerMonth: draft.requestsPerMonth,
    avgInputTokens: draft.avgInputTokens,
    avgOutputTokens: draft.avgOutputTokens,
    taskType: draft.taskType,
    qualityRequirement: draft.qualityRequirement,
    repeatedPrefixPercent: draft.repeatedPrefixPercent,
    batchEligiblePercent: draft.batchEligiblePercent,
  });

  if (!parsed.success) {
    return {
      ok: false,
      missingOrInvalidFields: parsed.error.issues.map((i) =>
        i.path.map(String).join("."),
      ),
      messages: parsed.error.issues.map((i) => i.message),
    };
  }

  return { ok: true, workload: parsed.data };
}
