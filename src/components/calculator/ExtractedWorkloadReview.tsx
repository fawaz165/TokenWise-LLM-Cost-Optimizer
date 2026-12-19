"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  Sparkles,
  Trash2,
} from "lucide-react";
import { PRICING_PROVIDERS } from "@/data/pricing-catalog";
import { convertDraftToWorkload } from "@/lib/ai/intake-normalization";
import { getModelById, getModelsByProvider } from "@/lib/pricing/catalog";
import {
  MAX_REQUESTS_PER_MONTH,
  MAX_TOKENS_PER_REQUEST,
  MAX_WORKLOAD_NAME_LENGTH,
  MAX_WORKLOADS,
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "@/lib/validation/workload";
import type {
  DraftWorkloadExtraction,
  DraftWorkloadFieldName,
  IntakeExtractionPayload,
} from "@/types/intake";
import type { ProviderId } from "@/types/pricing";
import type {
  QualityRequirement,
  TaskType,
  Workload,
} from "@/types/workload";

interface EditableDraftState {
  key: string;
  draft: DraftWorkloadExtraction;
  // String inputs preserve blank "" for missing numeric fields so we never silently default to 0.
  requestsPerMonthText: string;
  avgInputTokensText: string;
  avgOutputTokensText: string;
  repeatedPrefixPercentText: string;
  batchEligiblePercentText: string;
  userEditedFields: Set<DraftWorkloadFieldName>;
}

function toEditableDraft(
  draft: DraftWorkloadExtraction,
  index: number,
): EditableDraftState {
  return {
    key: `draft-${index}-${Date.now()}`,
    draft,
    requestsPerMonthText:
      draft.requestsPerMonth !== null ? String(draft.requestsPerMonth) : "",
    avgInputTokensText:
      draft.avgInputTokens !== null ? String(draft.avgInputTokens) : "",
    avgOutputTokensText:
      draft.avgOutputTokens !== null ? String(draft.avgOutputTokens) : "",
    repeatedPrefixPercentText:
      draft.repeatedPrefixPercent !== null
        ? String(draft.repeatedPrefixPercent)
        : "",
    batchEligiblePercentText:
      draft.batchEligiblePercent !== null
        ? String(draft.batchEligiblePercent)
        : "",
    userEditedFields: new Set(),
  };
}

function parseOptionalInt(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || !Number.isInteger(num)) return Number.NaN;
  return num;
}

function parseOptionalNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return Number.NaN;
  return num;
}

function getFieldBadgeInfo(
  item: EditableDraftState,
  field: DraftWorkloadFieldName,
): {
  label: string;
  className: string;
  icon: typeof CheckCircle2;
} {
  const { draft, userEditedFields } = item;
  if (userEditedFields.has(field)) {
    return {
      label: "Edited",
      className: "border-slate-300 bg-slate-100 text-slate-800",
      icon: CheckCircle2,
    };
  }
  if (field === "modelId" && draft.unsupportedModelMention) {
    return {
      label: "Unsupported model",
      className: "border-rose-200 bg-rose-50 text-rose-800",
      icon: AlertCircle,
    };
  }
  if (
    draft.ambiguousFields.some((entry) =>
      entry.toLowerCase().includes(field.toLowerCase()),
    )
  ) {
    return {
      label: "Needs confirmation",
      className: "border-amber-200 bg-amber-50 text-amber-900",
      icon: AlertTriangle,
    };
  }
  if (draft.missingFields.includes(field) || draft[field] === null) {
    return {
      label: "Missing",
      className: "border-rose-200 bg-rose-50 text-rose-800",
      icon: HelpCircle,
    };
  }
  if (draft.inferredFields.includes(field)) {
    return {
      label: "Inferred",
      className: "border-amber-200 bg-amber-50 text-amber-900",
      icon: Sparkles,
    };
  }
  return {
    label: "Supplied",
    className: "border-teal-200 bg-teal-50 text-teal-900",
    icon: CheckCircle2,
  };
}

function FieldBadge({
  item,
  field,
}: {
  item: EditableDraftState;
  field: DraftWorkloadFieldName;
}) {
  const info = getFieldBadgeInfo(item, field);
  const Icon = info.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${info.className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {info.label}
    </span>
  );
}

interface ExtractedWorkloadReviewProps {
  payload: IntakeExtractionPayload;
  existingWorkloadCount: number;
  onApply: (workloads: readonly Workload[], mode: "append" | "replace") => void;
  onCancel: () => void;
}

export function ExtractedWorkloadReview({
  payload,
  existingWorkloadCount,
  onApply,
  onCancel,
}: ExtractedWorkloadReviewProps) {
  const [items, setItems] = useState<EditableDraftState[]>(() =>
    payload.workloads.map((w, i) => toEditableDraft(w, i)),
  );
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const validations = useMemo(() => {
    return items.map((item, idx) =>
      convertDraftToWorkload(item.draft, `ai-workload-${idx + 1}`),
    );
  }, [items]);

  const allValid = items.length > 0 && validations.every((v) => v.ok);
  const wouldExceedMaxOnAppend =
    existingWorkloadCount + items.length > MAX_WORKLOADS;
  const exceedsMaxOnReplace = items.length > MAX_WORKLOADS;

  function updateItem(
    index: number,
    updater: (prev: EditableDraftState) => EditableDraftState,
  ) {
    setItems((prev) => prev.map((it, i) => (i === index ? updater(it) : it)));
    setApplyError(null);
  }

  function updateDraftField<K extends DraftWorkloadFieldName>(
    index: number,
    field: K,
    value: DraftWorkloadExtraction[K],
    textPatch?: Partial<
      Pick<
        EditableDraftState,
        | "requestsPerMonthText"
        | "avgInputTokensText"
        | "avgOutputTokensText"
        | "repeatedPrefixPercentText"
        | "batchEligiblePercentText"
      >
    >,
  ) {
    updateItem(index, (prev) => {
      const nextEdited = new Set(prev.userEditedFields);
      nextEdited.add(field);
      return {
        ...prev,
        ...textPatch,
        draft: {
          ...prev.draft,
          [field]: value,
        },
        userEditedFields: nextEdited,
      };
    });
  }

  function handleRemoveDraft(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
    setApplyError(null);
  }

  function handleApply(mode: "append" | "replace") {
    if (items.length === 0) {
      setApplyError("No draft workloads remain to transfer.");
      return;
    }
    if (mode === "append" && wouldExceedMaxOnAppend) {
      setApplyError(
        `Appending ${items.length} draft(s) to ${existingWorkloadCount} existing workload(s) exceeds the maximum of ${MAX_WORKLOADS}. Remove unwanted drafts or replace existing workloads instead.`,
      );
      return;
    }
    if (mode === "replace" && exceedsMaxOnReplace) {
      setApplyError(
        `Cannot apply more than ${MAX_WORKLOADS} workloads. Remove extra drafts first.`,
      );
      return;
    }

    const converted: Workload[] = [];
    for (let i = 0; i < items.length; i++) {
      const res = convertDraftToWorkload(items[i]!.draft, `ai-workload-${i + 1}`);
      if (!res.ok) {
        setApplyError(
          `Draft ${i + 1} still needs attention before continuing: ${res.messages.join(
            " ",
          )}`,
        );
        return;
      }
      converted.push(res.workload);
    }

    setApplyError(null);
    onApply(converted, mode);
  }

  const inputClass =
    "mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs transition-colors hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700";

  return (
    <section
      aria-labelledby="extracted-review-heading"
      className="mt-6 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h3
            id="extracted-review-heading"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Review extracted draft workloads ({items.length})
          </h3>
          <p className="mt-1 text-sm text-slate-600">{payload.summary}</p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Cancel review
        </button>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
          aria-hidden="true"
        />
        <p>
          <strong>Supplied</strong> and <strong>Inferred</strong> badges
          reflect AI extraction claims, not independently verified facts. Review
          every value and complete all missing fields before transferring to the
          calculator.
        </p>
      </div>

      {payload.globalWarnings.length > 0 && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
        >
          <p className="font-semibold">Extraction notes</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {payload.globalWarnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 space-y-5">
        {items.map((item, idx) => {
          const { draft } = item;
          const validation = validations[idx];
          const modelsForProvider = draft.providerId
            ? getModelsByProvider(draft.providerId)
            : [];
          const selectedModel =
            draft.providerId && draft.modelId
              ? getModelById(draft.providerId, draft.modelId)
              : undefined;
          const contextExceeded =
            selectedModel &&
            draft.avgInputTokens !== null &&
            draft.avgOutputTokens !== null &&
            draft.avgInputTokens + draft.avgOutputTokens >
              selectedModel.contextWindowTokens;
          const outputExceeded =
            selectedModel &&
            selectedModel.maxOutputTokens !== null &&
            draft.avgOutputTokens !== null &&
            draft.avgOutputTokens > selectedModel.maxOutputTokens;

          return (
            <fieldset
              key={item.key}
              className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/40 p-4 sm:p-5"
            >
              <legend className="sr-only">Extracted draft {idx + 1}</legend>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Draft {idx + 1}
                    {draft.name ? `: ${draft.name}` : ""}
                  </h4>
                  {validation?.ok ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-900">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Ready
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-800">
                      <AlertCircle className="h-3 w-3" aria-hidden="true" />
                      Needs completion
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleRemoveDraft(idx)}
                  aria-label={`Remove draft ${idx + 1}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              </div>

              {(draft.assumptions.length > 0 ||
                draft.ambiguousFields.length > 0 ||
                draft.warnings.length > 0 ||
                draft.unsupportedModelMention) && (
                <div className="mt-3 space-y-2 text-xs">
                  {draft.unsupportedModelMention && (
                    <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-900">
                      <strong>Unsupported model mentioned:</strong>{" "}
                      <code>{draft.unsupportedModelMention}</code>. Select a
                      verified catalog model below before calculating.
                    </p>
                  )}
                  {draft.assumptions.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-amber-950">
                      <p className="font-semibold">Assumptions &amp; conversions</p>
                      <ul className="mt-0.5 list-disc pl-4">
                        {draft.assumptions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {draft.ambiguousFields.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-950">
                      <p className="font-semibold">Needs confirmation</p>
                      <ul className="mt-0.5 list-disc pl-4">
                        {draft.ambiguousFields.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {draft.warnings.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700">
                      <p className="font-semibold">Warnings</p>
                      <ul className="mt-0.5 list-disc pl-4">
                        {draft.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {(contextExceeded || outputExceeded) && (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
                >
                  {contextExceeded && (
                    <p>
                      Combined input + output tokens exceed{" "}
                      {selectedModel.displayName}&rsquo;s context window (
                      {selectedModel.contextWindowTokens.toLocaleString("en-US")}{" "}
                      tokens).
                    </p>
                  )}
                  {outputExceeded && (
                    <p>
                      Average output tokens exceed {selectedModel.displayName}
                      &rsquo;s maximum output limit (
                      {selectedModel.maxOutputTokens?.toLocaleString("en-US")}{" "}
                      tokens).
                    </p>
                  )}
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`draft-${idx}-name`}
                      className="text-xs font-medium text-slate-800"
                    >
                      Workload name
                    </label>
                    <FieldBadge item={item} field="name" />
                  </div>
                  <input
                    id={`draft-${idx}-name`}
                    type="text"
                    maxLength={MAX_WORKLOAD_NAME_LENGTH}
                    value={draft.name ?? ""}
                    onChange={(e) =>
                      updateDraftField(
                        idx,
                        "name",
                        e.target.value ? e.target.value : null,
                      )
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`draft-${idx}-provider`}
                      className="text-xs font-medium text-slate-800"
                    >
                      Provider <span className="text-rose-700">*</span>
                    </label>
                    <FieldBadge item={item} field="providerId" />
                  </div>
                  <select
                    id={`draft-${idx}-provider`}
                    value={draft.providerId ?? ""}
                    onChange={(e) => {
                      const nextProvider = (e.target.value || null) as ProviderId | null;
                      updateItem(idx, (prev) => {
                        const nextEdited = new Set(prev.userEditedFields);
                        nextEdited.add("providerId");
                        nextEdited.add("modelId");
                        return {
                          ...prev,
                          draft: {
                            ...prev.draft,
                            providerId: nextProvider,
                            modelId: null,
                          },
                          userEditedFields: nextEdited,
                        };
                      });
                    }}
                    className={inputClass}
                  >
                    <option value="">Select provider…</option>
                    {PRICING_PROVIDERS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.displayName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`draft-${idx}-model`}
                      className="text-xs font-medium text-slate-800"
                    >
                      Model <span className="text-rose-700">*</span>
                    </label>
                    <FieldBadge item={item} field="modelId" />
                  </div>
                  <select
                    id={`draft-${idx}-model`}
                    value={draft.modelId ?? ""}
                    disabled={!draft.providerId}
                    onChange={(e) =>
                      updateDraftField(
                        idx,
                        "modelId",
                        e.target.value ? e.target.value : null,
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">
                      {draft.providerId
                        ? "Select model…"
                        : "Select a provider first"}
                    </option>
                    {modelsForProvider.map((m) => (
                      <option key={m.modelId} value={m.modelId}>
                        {m.displayName} ({m.modelId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`draft-${idx}-requests`}
                      className="text-xs font-medium text-slate-800"
                    >
                      Monthly requests <span className="text-rose-700">*</span>
                    </label>
                    <FieldBadge item={item} field="requestsPerMonth" />
                  </div>
                  <input
                    id={`draft-${idx}-requests`}
                    type="number"
                    min={1}
                    max={MAX_REQUESTS_PER_MONTH}
                    step={1}
                    value={item.requestsPerMonthText}
                    onChange={(e) =>
                      updateDraftField(
                        idx,
                        "requestsPerMonth",
                        parseOptionalInt(e.target.value),
                        { requestsPerMonthText: e.target.value },
                      )
                    }
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`draft-${idx}-in`}
                        className="text-xs font-medium text-slate-800"
                      >
                        Avg input tokens <span className="text-rose-700">*</span>
                      </label>
                      <FieldBadge item={item} field="avgInputTokens" />
                    </div>
                    <input
                      id={`draft-${idx}-in`}
                      type="number"
                      min={0}
                      max={MAX_TOKENS_PER_REQUEST}
                      step={1}
                      value={item.avgInputTokensText}
                      onChange={(e) =>
                        updateDraftField(
                          idx,
                          "avgInputTokens",
                          parseOptionalInt(e.target.value),
                          { avgInputTokensText: e.target.value },
                        )
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`draft-${idx}-out`}
                        className="text-xs font-medium text-slate-800"
                      >
                        Avg output tokens <span className="text-rose-700">*</span>
                      </label>
                      <FieldBadge item={item} field="avgOutputTokens" />
                    </div>
                    <input
                      id={`draft-${idx}-out`}
                      type="number"
                      min={0}
                      max={MAX_TOKENS_PER_REQUEST}
                      step={1}
                      value={item.avgOutputTokensText}
                      onChange={(e) =>
                        updateDraftField(
                          idx,
                          "avgOutputTokens",
                          parseOptionalInt(e.target.value),
                          { avgOutputTokensText: e.target.value },
                        )
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`draft-${idx}-task`}
                      className="text-xs font-medium text-slate-800"
                    >
                      Task type <span className="text-rose-700">*</span>
                    </label>
                    <FieldBadge item={item} field="taskType" />
                  </div>
                  <select
                    id={`draft-${idx}-task`}
                    value={draft.taskType ?? ""}
                    onChange={(e) =>
                      updateDraftField(
                        idx,
                        "taskType",
                        (e.target.value || null) as TaskType | null,
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">Select task type…</option>
                    {TASK_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`draft-${idx}-quality`}
                      className="text-xs font-medium text-slate-800"
                    >
                      Quality requirement <span className="text-rose-700">*</span>
                    </label>
                    <FieldBadge item={item} field="qualityRequirement" />
                  </div>
                  <select
                    id={`draft-${idx}-quality`}
                    value={draft.qualityRequirement ?? ""}
                    onChange={(e) =>
                      updateDraftField(
                        idx,
                        "qualityRequirement",
                        (e.target.value || null) as QualityRequirement | null,
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">Select quality requirement…</option>
                    {QUALITY_REQUIREMENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`draft-${idx}-prefix`}
                      className="text-xs font-medium text-slate-800"
                    >
                      Repeated prefix (%) <span className="text-rose-700">*</span>
                    </label>
                    <FieldBadge item={item} field="repeatedPrefixPercent" />
                  </div>
                  <input
                    id={`draft-${idx}-prefix`}
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={item.repeatedPrefixPercentText}
                    onChange={(e) =>
                      updateDraftField(
                        idx,
                        "repeatedPrefixPercent",
                        parseOptionalNumber(e.target.value),
                        { repeatedPrefixPercentText: e.target.value },
                      )
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`draft-${idx}-batch`}
                      className="text-xs font-medium text-slate-800"
                    >
                      Batch-eligible (%) <span className="text-rose-700">*</span>
                    </label>
                    <FieldBadge item={item} field="batchEligiblePercent" />
                  </div>
                  <input
                    id={`draft-${idx}-batch`}
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={item.batchEligiblePercentText}
                    onChange={(e) =>
                      updateDraftField(
                        idx,
                        "batchEligiblePercent",
                        parseOptionalNumber(e.target.value),
                        { batchEligiblePercentText: e.target.value },
                      )
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              {validation && !validation.ok && (
                <p
                  role="alert"
                  className="mt-3 text-xs font-medium text-rose-700"
                >
                  {validation.messages.join(" ")}
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      {applyError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-900"
        >
          {applyError}
        </div>
      )}

      {wouldExceedMaxOnAppend && items.length > 0 && (
        <p className="mt-4 text-xs font-medium text-amber-900">
          Adding {items.length} draft(s) to {existingWorkloadCount} existing
          workload(s) exceeds the maximum of {MAX_WORKLOADS}. Remove extra
          drafts or choose Replace existing workloads.
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <p className="text-xs text-slate-600">
          Confirmed drafts transfer to the manual calculator review step;
          savings are never calculated automatically.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          {existingWorkloadCount > 0 ? (
            <>
              <button
                type="button"
                disabled={!allValid || wouldExceedMaxOnAppend}
                onClick={() => handleApply("append")}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Add extracted workloads
              </button>

              {!confirmReplace ? (
                <button
                  type="button"
                  disabled={!allValid || exceedsMaxOnReplace}
                  onClick={() => setConfirmReplace(true)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Replace existing workloads
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs">
                  <span className="font-medium text-rose-900">
                    Replace all {existingWorkloadCount}?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReplace(false);
                      handleApply("replace");
                    }}
                    className="rounded bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800"
                  >
                    Confirm replace
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReplace(false)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Keep
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={!allValid || exceedsMaxOnReplace}
              onClick={() => handleApply("replace")}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Confirm &amp; review workloads
            </button>
          )}

          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
