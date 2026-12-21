"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Info,
  Loader2,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  INTAKE_CLIENT_MAX_INPUT_CHARS,
  INTAKE_EXAMPLE_DESCRIPTIONS,
  requestWorkloadExtraction,
  type IntakeFetchFn,
} from "@/lib/ai/intake-client";
import { createIntakeRequestTracker } from "@/lib/ai/intake-workflow";
import type { IntakeExtractionPayload } from "@/types/intake";
import { IntakeErrorNotice } from "./IntakeErrorNotice";

interface NaturalLanguageIntakeProps {
  description: string;
  onDescriptionChange: (next: string) => void;
  onExtracted: (payload: IntakeExtractionPayload) => void;
  onManualFallback: () => void;
  intakeFetcher?: IntakeFetchFn;
}

export function NaturalLanguageIntake({
  description,
  onDescriptionChange,
  onExtracted,
  onManualFallback,
  intakeFetcher,
}: NaturalLanguageIntakeProps) {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");

  const trackerRef = useRef<ReturnType<typeof createIntakeRequestTracker> | null>(null);
  if (trackerRef.current === null) {
    trackerRef.current = createIntakeRequestTracker();
  }
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const tracker = trackerRef.current;
    return () => {
      tracker?.cancel();
    };
  }, []);

  const charCount = description.length;
  const isOverLimit = charCount > INTAKE_CLIENT_MAX_INPUT_CHARS;

  function handleSelectExample(exampleText: string) {
    onDescriptionChange(exampleText);
    setValidationError(null);
    setErrorMessage(null);
    setStatusMessage("Example description loaded. Review it and click Extract my workloads.");
    textareaRef.current?.focus();
  }

  function handleCancel() {
    trackerRef.current?.cancel();
    setLoading(false);
    setStatusMessage("Extraction cancelled.");
  }

  async function handleExtract() {
    if (loading) {
      return;
    }

    const trimmed = description.trim();
    if (!trimmed) {
      setValidationError(
        "Enter a workload description or pick an illustrative example below.",
      );
      setErrorMessage(null);
      textareaRef.current?.focus();
      return;
    }
    if (description.length > INTAKE_CLIENT_MAX_INPUT_CHARS) {
      setValidationError(
        `Description exceeds the ${INTAKE_CLIENT_MAX_INPUT_CHARS.toLocaleString(
          "en-US",
        )}-character limit.`,
      );
      setErrorMessage(null);
      textareaRef.current?.focus();
      return;
    }

    setValidationError(null);
    setErrorMessage(null);
    setLoading(true);
    setStatusMessage("Extracting workload draft details…");

    const tracker = trackerRef.current!;
    const { id: currentRequestId, signal } = tracker.begin();

    const result = await requestWorkloadExtraction({
      description,
      signal,
      fetchImpl: intakeFetcher,
    });

    // Guard against stale responses or cancelled requests.
    if (!tracker.isCurrent(currentRequestId)) {
      return;
    }

    tracker.finish(currentRequestId);
    setLoading(false);

    if (!result.ok) {
      setErrorMessage(result.error.message);
      setStatusMessage(result.error.message);
      return;
    }

    setErrorMessage(null);
    setStatusMessage(
      `Extracted ${result.data.workloads.length} workload draft${
        result.data.workloads.length === 1 ? "" : "s"
      } for review.`,
    );
    onExtracted(result.data);
  }

  return (
    <section
      aria-labelledby="ai-intake-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="ai-intake-heading"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Describe your LLM workloads
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Tell us which models you use, your request volumes and token usage.
            Review the extracted details before calculating savings.
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
          aria-hidden="true"
        />
        <p>
          <strong>Availability notice:</strong> Live AI extraction depends on
          server configuration, rate limits, and daily budget controls, and may
          be disabled in some environments. Manual entry is always available.
        </p>
      </div>

      <div className="mt-5">
        <p className="text-xs font-medium text-slate-700">
          Illustrative examples (loads text only — never auto-submits):
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {INTAKE_EXAMPLE_DESCRIPTIONS.map((example) => (
            <button
              key={example.id}
              type="button"
              disabled={loading}
              onClick={() => handleSelectExample(example.description)}
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition-colors hover:border-teal-300 hover:bg-teal-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="block text-xs font-semibold text-slate-900">
                {example.label}
              </span>
              <span className="mt-0.5 block text-[11px] text-slate-600">
                {example.subtitle}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2">
          <label
            htmlFor="ai-workload-description"
            className="block text-sm font-medium text-slate-800"
          >
            Workload description
          </label>
          <span
            id="ai-char-counter"
            className={`text-xs tabular-nums ${
              isOverLimit ? "font-semibold text-rose-700" : "text-slate-500"
            }`}
          >
            {charCount.toLocaleString("en-US")} /{" "}
            {INTAKE_CLIENT_MAX_INPUT_CHARS.toLocaleString("en-US")} characters
          </span>
        </div>

        <textarea
          ref={textareaRef}
          id="ai-workload-description"
          rows={5}
          value={description}
          disabled={loading}
          onChange={(e) => {
            onDescriptionChange(e.target.value);
            if (validationError) setValidationError(null);
          }}
          placeholder="Example: We use Anthropic claude-sonnet-5-5 for customer support with 500,000 requests/month, 1,200 input tokens, and 200 output tokens..."
          aria-invalid={Boolean(validationError || isOverLimit)}
          aria-describedby={`ai-char-counter ai-privacy-notice${
            validationError ? " ai-validation-error" : ""
          }`}
          className={`mt-1.5 block w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 shadow-2xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 disabled:bg-slate-50 disabled:text-slate-500 ${
            validationError || isOverLimit
              ? "border-rose-500 focus-visible:outline-rose-600"
              : "border-slate-300 hover:border-slate-400"
          }`}
        />

        {validationError && (
          <p
            id="ai-validation-error"
            role="alert"
            className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-700"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {validationError}
          </p>
        )}

        <p
          id="ai-privacy-notice"
          className="mt-2.5 flex items-start gap-2 text-xs leading-relaxed text-slate-600"
        >
          <ShieldAlert
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500"
            aria-hidden="true"
          />
          <span>
            Your description is sent to Gemini for workload extraction. Avoid
            including API keys, personal information or confidential customer
            data. Raw descriptions are kept in this session only and are not
            saved to LocalStorage.
          </span>
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleExtract}
          disabled={loading || isOverLimit}
          aria-busy={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Extracting…
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Extract my workloads
            </>
          )}
        </button>

        {loading && (
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Cancel
          </button>
        )}

        <button
          type="button"
          onClick={onManualFallback}
          className="text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-900 hover:decoration-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Switch to manual entry
        </button>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </p>

      {errorMessage && (
        <IntakeErrorNotice
          message={errorMessage}
          onManualFallback={onManualFallback}
        />
      )}
    </section>
  );
}
