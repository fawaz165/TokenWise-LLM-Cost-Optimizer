"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Plus,
  RotateCcw,
} from "lucide-react";
import {
  clearPersistedWorkloads,
  loadPersistedWorkloads,
  savePersistedWorkloads,
} from "@/lib/storage/workload-storage";
import {
  createDefaultWorkload,
  EXAMPLE_WORKLOADS,
} from "@/lib/utils/workloads";
import {
  DEFAULT_CALCULATOR_ASSUMPTIONS,
  runCalculatorAnalysis,
  type CalculatorAssumptions,
} from "@/lib/engine/calculator-runner";
import type { IntakeFetchFn } from "@/lib/ai/intake-client";
import { mergeExtractedWorkloads } from "@/lib/ai/intake-workflow";
import {
  CalculatorFormSchema,
  MAX_WORKLOADS,
} from "@/lib/validation/workload";
import type { BaselineEngineIssue } from "@/types/engine";
import type { IntakeExtractionPayload } from "@/types/intake";
import type { PortfolioOptimizationResult } from "@/types/optimization";
import type {
  CalculatorFormValues,
  Workload,
  WorkloadList,
} from "@/types/workload";
import { Badge } from "@/components/ui/Badge";
import { NaturalLanguageIntake } from "./NaturalLanguageIntake";
import { WorkloadCard } from "./WorkloadCard";
import {
  WorkloadInputMode,
  type CalculatorInputMode,
} from "./WorkloadInputMode";
import { WorkloadSummaryReview } from "./WorkloadSummaryReview";

const ExtractedWorkloadReview = dynamic(
  () =>
    import("./ExtractedWorkloadReview").then(
      (mod) => mod.ExtractedWorkloadReview,
    ),
  { ssr: false },
);

const OptimizationResultsPanel = dynamic(
  () =>
    import("./OptimizationResultsPanel").then(
      (mod) => mod.OptimizationResultsPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-2xs"
      >
        Loading optimization breakdown and charts…
      </div>
    ),
  },
);

interface WorkloadCalculatorProps {
  intakeFetcher?: IntakeFetchFn;
}

export function WorkloadCalculator({
  intakeFetcher,
}: WorkloadCalculatorProps = {}) {
  const [inputMode, setInputMode] = useState<CalculatorInputMode>("manual");
  const [aiDescription, setAiDescription] = useState("");
  const [extractedPayload, setExtractedPayload] =
    useState<IntakeExtractionPayload | null>(null);
  const [ready, setReady] = useState(false);
  const [edited, setEdited] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const resetButton = useRef<HTMLButtonElement>(null);
  const [reviewedWorkloads, setReviewedWorkloads] =
    useState<WorkloadList | null>(null);
  const [assumptions, setAssumptions] = useState<CalculatorAssumptions>(
    DEFAULT_CALCULATOR_ASSUMPTIONS,
  );
  const [analysisResult, setAnalysisResult] =
    useState<PortfolioOptimizationResult | null>(null);
  const [engineIssues, setEngineIssues] = useState<
    readonly BaselineEngineIssue[]
  >([]);
  const [staleNotice, setStaleNotice] = useState(false);

  const {
    control,
    register,
    setValue,
    setFocus,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<CalculatorFormValues>({
    resolver: zodResolver(CalculatorFormSchema),
    mode: "onBlur",
    defaultValues: {
      workloads: [createDefaultWorkload()],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "workloads",
    keyName: "fieldKey",
  });

  const watchedWorkloads = useWatch({
    control,
    name: "workloads",
  });

  const isDemoData = (watchedWorkloads ?? []).some((w) =>
    w.id?.startsWith("example-"),
  );

  // Hydrate strictly on the client after mount to avoid SSR hydration mismatches.
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) {
        return;
      }
      const loaded = loadPersistedWorkloads();
      if (loaded.status === "ok") {
        reset({ workloads: loaded.workloads });
      } else if (
        loaded.status === "corrupted" ||
        loaded.status === "version_mismatch"
      ) {
        setStorageNotice(
          "Saved workloads could not be restored. Valid edits will replace the saved copy.",
        );
      } else if (loaded.status === "unavailable") {
        setStorageNotice(
          "Browser storage could not be read. You can still enter and review workloads.",
        );
      }
      setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [reset]);

  // Persist valid form edits automatically after initial hydration.
  useEffect(() => {
    if (!ready || !edited) {
      return;
    }
    const parsed = CalculatorFormSchema.safeParse({
      workloads: watchedWorkloads,
    });
    if (parsed.success) {
      const saved = savePersistedWorkloads(parsed.data.workloads);
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) {
          setSaveFailed(!saved.ok);
          if (saved.ok) setStorageNotice(null);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [edited, ready, watchedWorkloads]);

  function markEdited() {
    setEdited(true);
    setReviewedWorkloads(null);
    setEngineIssues([]);
    if (analysisResult !== null) {
      setAnalysisResult(null);
      setStaleNotice(true);
    }
  }

  function handleAddWorkload() {
    if (fields.length >= MAX_WORKLOADS) {
      return;
    }
    const existingIds = (watchedWorkloads ?? []).map((w) => w.id);
    append(createDefaultWorkload(existingIds), {
      focusName: `workloads.${fields.length}.name`,
    });
    markEdited();
  }

  function handleRemoveWorkload(index: number) {
    if (fields.length <= 1) {
      return;
    }
    remove(index);
    markEdited();
    requestAnimationFrame(() => {
      setFocus(`workloads.${Math.min(index, fields.length - 2)}.name`);
    });
  }

  function handleLoadExample() {
    reset({ workloads: EXAMPLE_WORKLOADS.map((w) => ({ ...w })) });
    setConfirmReset(false);
    markEdited();
  }

  function handleConfirmedReset() {
    setEdited(false);
    reset({ workloads: [createDefaultWorkload()] });
    const cleared = clearPersistedWorkloads();
    setConfirmReset(false);
    setStorageNotice(
      cleared ? null : "Saved workloads could not be cleared from browser storage.",
    );
    setSaveFailed(false);
    setReviewedWorkloads(null);
    setAnalysisResult(null);
    setEngineIssues([]);
    setStaleNotice(false);
    resetButton.current?.focus();
  }

  function onSubmitValid(values: CalculatorFormValues) {
    setReviewedWorkloads(values.workloads);
    setStaleNotice(false);
    setEngineIssues([]);
  }

  function handleCalculateSavings(
    workloadsToRun: WorkloadList,
    activeAssumptions: CalculatorAssumptions = assumptions,
  ) {
    const res = runCalculatorAnalysis(workloadsToRun, activeAssumptions);
    if (!res.ok) {
      setAnalysisResult(null);
      setEngineIssues(res.issues);
      return;
    }
    setEngineIssues([]);
    setStaleNotice(false);
    setAnalysisResult(res.data.optimization);
    requestAnimationFrame(() => {
      document.getElementById("results-heading")?.focus();
    });
  }

  function handleAssumptionsChange(nextAssumptions: CalculatorAssumptions) {
    setAssumptions(nextAssumptions);
    if (!reviewedWorkloads) {
      return;
    }
    const res = runCalculatorAnalysis(reviewedWorkloads, nextAssumptions);
    if (!res.ok) {
      setAnalysisResult(null);
      setEngineIssues(res.issues);
      return;
    }
    setEngineIssues([]);
    setAnalysisResult(res.data.optimization);
  }

  function handleEditWorkloads() {
    setInputMode("manual");
    document
      .getElementById("workload-entries")
      ?.scrollIntoView({ behavior: "smooth" });
    setFocus("workloads.0.name");
  }

  function handleApplyExtractedWorkloads(
    incoming: readonly Workload[],
    mode: "append" | "replace",
  ) {
    const existing = watchedWorkloads ?? [];
    const merged = mergeExtractedWorkloads({
      existing,
      incoming,
      mode,
      hasExistingResults: analysisResult !== null,
    });
    if (!merged.ok) {
      return;
    }

    reset({ workloads: [...merged.workloads] });
    setEdited(true);
    setEngineIssues([]);
    if (merged.shouldInvalidateResults) {
      setAnalysisResult(null);
      setStaleNotice(merged.showStaleNotice);
    } else {
      setStaleNotice(false);
    }
    setExtractedPayload(null);
    setReviewedWorkloads([...merged.workloads] as WorkloadList);
    setInputMode("manual");
  }

  const rootWorkloadsError =
    typeof errors.workloads?.message === "string"
      ? errors.workloads.message
      : typeof errors.workloads?.root?.message === "string"
        ? errors.workloads.root.message
        : null;

  return (
    <div>
      {!ready && <p role="status">Loading workloads…</p>}
      {(saveFailed || storageNotice) && (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <AlertCircle
            className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <p>
            {saveFailed
              ? "Changes could not be saved. Keep this page open to continue working."
              : storageNotice}
          </p>
        </div>
      )}

      {isDemoData && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-sm text-teal-950">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="teal">
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              Demonstration Example Data
            </Badge>
            <span>
              You are viewing sample workloads for illustration—edit any field to
              match your own traffic.
            </span>
          </div>
        </div>
      )}

      <WorkloadInputMode mode={inputMode} onModeChange={setInputMode} />

      <div
        id="input-mode-panel-ai"
        role="tabpanel"
        aria-labelledby="input-mode-tab-ai"
        hidden={inputMode !== "ai"}
      >
        <NaturalLanguageIntake
          description={aiDescription}
          onDescriptionChange={setAiDescription}
          onExtracted={(payload) => setExtractedPayload(payload)}
          onManualFallback={() => setInputMode("manual")}
          intakeFetcher={intakeFetcher}
        />

        {extractedPayload && (
          <ExtractedWorkloadReview
            payload={extractedPayload}
            existingWorkloadCount={fields.length}
            onApply={handleApplyExtractedWorkloads}
            onCancel={() => setExtractedPayload(null)}
          />
        )}
      </div>

      <div
        id="input-mode-panel-manual"
        role="tabpanel"
        aria-labelledby="input-mode-tab-manual"
        hidden={inputMode !== "manual"}
      >
      <div
        id="workload-entries"
        className="mb-6 flex scroll-mt-24 flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:px-6"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleAddWorkload}
            disabled={!ready || fields.length >= MAX_WORKLOADS}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add workload ({fields.length}/{MAX_WORKLOADS})
          </button>

          <button
            type="button"
            onClick={handleLoadExample}
            disabled={!ready}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <FlaskConical className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Load example workload (Demo)
          </button>
        </div>

        <div>
          <button
            ref={resetButton}
            type="button"
            disabled={!ready}
            aria-expanded={confirmReset}
            aria-controls="confirm-workload-reset"
            onClick={() => setConfirmReset(!confirmReset)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset workloads
          </button>
          <div
            id="confirm-workload-reset"
            hidden={!confirmReset}
            className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs"
          >
            <span className="font-medium text-rose-900">
              Reset all workloads?
            </span>
            <button
              type="button"
              onClick={handleConfirmedReset}
              className="rounded-md bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-rose-700"
            >
              Confirm reset
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                resetButton.current?.focus();
              }}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>

      <form
        noValidate
        inert={!ready}
        onChange={markEdited}
        onSubmit={handleSubmit(onSubmitValid, () => {
          setReviewedWorkloads(null);
          setAnalysisResult(null);
          setEngineIssues([]);
        })}
        className="space-y-6"
      >
        {rootWorkloadsError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800"
          >
            {rootWorkloadsError}
          </div>
        )}

        {fields.map((field, index) => (
          <WorkloadCard
            key={field.fieldKey}
            index={index}
            totalCount={fields.length}
            control={control}
            register={register}
            setValue={setValue}
            errors={errors.workloads}
            onRemove={handleRemoveWorkload}
          />
        ))}

        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center">
          <p className="text-xs leading-relaxed text-slate-600">
            Required fields are marked with{" "}
            <span className="font-semibold text-rose-700">*</span>. Valid
            workloads are automatically saved to browser LocalStorage.
          </p>

          <button
            type="submit"
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Review workload
          </button>
        </div>
      </form>
      </div>

      {staleNotice && !analysisResult && (
        <div
          role="status"
          className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <p>
            Workloads changed since your last calculation. Previously displayed
            totals were cleared so outdated results are not shown—click{" "}
            <strong>Review workload</strong> and{" "}
            <strong>Calculate savings</strong> to compute updated numbers.
          </p>
        </div>
      )}

      {reviewedWorkloads && (
        <WorkloadSummaryReview
          workloads={reviewedWorkloads}
          onCalculateSavings={() => handleCalculateSavings(reviewedWorkloads)}
          hasResults={analysisResult !== null}
          engineIssues={engineIssues}
        />
      )}

      {analysisResult && reviewedWorkloads && (
        <OptimizationResultsPanel
          result={analysisResult}
          assumptions={assumptions}
          workloads={reviewedWorkloads}
          onAssumptionsChange={handleAssumptionsChange}
          onEditWorkloads={handleEditWorkloads}
        />
      )}
    </div>
  );
}
