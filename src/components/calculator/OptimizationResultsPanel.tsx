"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import {
  AlertCircle,
  ArrowUp,
  ChevronDown,
  Info,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import {
  CalculatorAssumptionsSchema,
  DEFAULT_CALCULATOR_ASSUMPTIONS,
  type CalculatorAssumptions,
} from "@/lib/engine/calculator-runner";
import { formatPicoUsdForDisplay } from "@/lib/engine/precision";
import type { PortfolioOptimizationResult } from "@/types/optimization";
import type { WorkloadList } from "@/types/workload";
import { Badge } from "@/components/ui/Badge";
import { MeterlineCtaCard } from "./MeterlineCtaCard";
import { SaveAndSharePanel } from "./SaveAndSharePanel";
import { WorkloadResultCard } from "./WorkloadResultCard";

const SavingsCharts = dynamic(
  () => import("./SavingsCharts").then((mod) => mod.SavingsCharts),
  {
    ssr: false,
    loading: () => (
      <div
        className="mt-6 grid grid-cols-1 gap-4 @3xl:grid-cols-2"
        aria-hidden="true"
      >
        <div className="h-80 rounded-xl border border-slate-200 bg-slate-50" />
        <div className="h-80 rounded-xl border border-slate-200 bg-slate-50" />
      </div>
    ),
  },
);

interface OptimizationResultsPanelProps {
  result: PortfolioOptimizationResult;
  assumptions: CalculatorAssumptions;
  workloads?: WorkloadList;
  onAssumptionsChange: (next: CalculatorAssumptions) => void;
  onEditWorkloads: () => void;
}

interface AssumptionDraftStrings {
  cacheHitRatePercent: string;
  easyRequestPercent: string;
  deepseekOffPeakSharePercent: string;
  cacheStorageHoursPerMonth: string;
}

function toDraftStrings(a: CalculatorAssumptions): AssumptionDraftStrings {
  return {
    cacheHitRatePercent: String(a.cacheHitRatePercent),
    easyRequestPercent: String(a.easyRequestPercent),
    deepseekOffPeakSharePercent: String(a.deepseekOffPeakSharePercent),
    cacheStorageHoursPerMonth: String(a.cacheStorageHoursPerMonth),
  };
}

export function OptimizationResultsPanel({
  result,
  assumptions,
  workloads,
  onAssumptionsChange,
  onEditWorkloads,
}: OptimizationResultsPanelProps) {
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);
  const [draftStrings, setDraftStrings] = useState<AssumptionDraftStrings>(() =>
    toDraftStrings(assumptions),
  );
  const [assumptionErrors, setAssumptionErrors] = useState<
    Partial<Record<keyof CalculatorAssumptions, string>>
  >({});

  const hasInvalidAssumptions = Object.keys(assumptionErrors).length > 0;

  function handleDraftChange(
    field: keyof CalculatorAssumptions,
    rawValue: string,
  ) {
    const nextDraft = { ...draftStrings, [field]: rawValue };
    setDraftStrings(nextDraft);

    const parsedCandidate = {
      cacheHitRatePercent:
        nextDraft.cacheHitRatePercent.trim() === ""
          ? Number.NaN
          : Number(nextDraft.cacheHitRatePercent),
      easyRequestPercent:
        nextDraft.easyRequestPercent.trim() === ""
          ? Number.NaN
          : Number(nextDraft.easyRequestPercent),
      deepseekOffPeakSharePercent:
        nextDraft.deepseekOffPeakSharePercent.trim() === ""
          ? Number.NaN
          : Number(nextDraft.deepseekOffPeakSharePercent),
      cacheStorageHoursPerMonth:
        nextDraft.cacheStorageHoursPerMonth.trim() === ""
          ? Number.NaN
          : Number(nextDraft.cacheStorageHoursPerMonth),
    };

    const validated = CalculatorAssumptionsSchema.safeParse(parsedCandidate);
    if (!validated.success) {
      const nextErrs: Partial<Record<keyof CalculatorAssumptions, string>> = {};
      for (const issue of validated.error.issues) {
        const key = issue.path[0] as keyof CalculatorAssumptions | undefined;
        if (key && !nextErrs[key]) {
          nextErrs[key] = issue.message;
        }
      }
      setAssumptionErrors(nextErrs);
      return;
    }

    setAssumptionErrors({});
    onAssumptionsChange(validated.data);
  }

  function handleResetAssumptions() {
    setDraftStrings(toDraftStrings(DEFAULT_CALCULATOR_ASSUMPTIONS));
    setAssumptionErrors({});
    onAssumptionsChange(DEFAULT_CALCULATOR_ASSUMPTIONS);
  }

  const { strategyBreakdown: sb, committedCapacityScenario: cc } = result;
  const strategyRows = [
    {
      id: "model_downgrade",
      label: "Model downgrade (verified)",
      value: sb.modelDowngradePicoUsd,
      note: "Competing with routing",
    },
    {
      id: "prompt_caching",
      label: "Prompt caching",
      value: sb.promptCachingPicoUsd,
      note: `${result.optionsApplied.cacheHitRatePercent}% assumed warm hits`,
    },
    {
      id: "batch_processing",
      label: "Batch processing",
      value: sb.batchProcessingPicoUsd,
      note: "Verified 24h async discount",
    },
    {
      id: "multi_tier_routing",
      label: "Multi-tier routing",
      value: sb.multiTierRoutingPicoUsd,
      note: `${result.optionsApplied.easyRequestPercent}% easy split`,
    },
    {
      id: "deepseek_off_peak",
      label: "DeepSeek off-peak UTC",
      value: sb.deepseekOffPeakPicoUsd,
      note: `${result.optionsApplied.deepseekOffPeakSharePercent}% schedulable share`,
    },
  ] as const;

  const isZeroSavings = result.monthlySavingsPicoUsd === 0n;

  return (
    <section
      id="optimization-results"
      aria-labelledby="results-heading"
      className="mt-8 space-y-6 scroll-mt-24"
    >
      {/* Results header & metadata bar */}
      <div className="rounded-2xl border border-teal-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="teal">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Deterministic Engine Results
              </Badge>
              <span className="text-xs text-slate-500">
                {result.workloads.length}{" "}
                {result.workloads.length === 1 ? "workload" : "workloads"}{" "}
                analyzed • Pricing verified{" "}
                {result.pricingVerificationDates.join(", ")}
              </span>
            </div>
            <h2
              id="results-heading"
              tabIndex={-1}
              className="mt-3 text-2xl font-semibold tracking-tight text-slate-900"
            >
              Estimated optimization savings
            </h2>
          </div>

          <button
            type="button"
            onClick={onEditWorkloads}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            Edit workloads
          </button>
        </div>

        {/* Advanced Assumptions Toggle + Invalid Assumption Notice */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <button
            type="button"
            aria-expanded={assumptionsOpen}
            aria-controls="advanced-assumptions-panel"
            onClick={() => setAssumptionsOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-3 rounded-md text-left text-sm font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal
                className="h-4 w-4 text-teal-700"
                aria-hidden="true"
              />
              Advanced Assumptions (Configurable Scenario Inputs)
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                assumptionsOpen ? "rotate-180 text-teal-700" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          <div
            id="advanced-assumptions-panel"
            hidden={!assumptionsOpen}
            className="mt-4 border-t border-slate-200 pt-4"
          >
            <p className="text-xs leading-relaxed text-slate-600">
              These are configurable scenario assumptions—not measured telemetry
              from your production traffic. Valid changes recalculate savings
              immediately.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="assumption-cache-hit"
                  className="block text-xs font-medium text-slate-800"
                >
                  Assumed warm cache hit rate (%)
                </label>
                <input
                  id="assumption-cache-hit"
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={draftStrings.cacheHitRatePercent}
                  onChange={(e) =>
                    handleDraftChange("cacheHitRatePercent", e.target.value)
                  }
                  aria-invalid={Boolean(assumptionErrors.cacheHitRatePercent)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700"
                />
                {assumptionErrors.cacheHitRatePercent && (
                  <p role="alert" className="mt-1 text-xs text-rose-700">
                    {assumptionErrors.cacheHitRatePercent}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="assumption-easy-routing"
                  className="block text-xs font-medium text-slate-800"
                >
                  Easy-request routing share (%)
                </label>
                <input
                  id="assumption-easy-routing"
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={draftStrings.easyRequestPercent}
                  onChange={(e) =>
                    handleDraftChange("easyRequestPercent", e.target.value)
                  }
                  aria-invalid={Boolean(assumptionErrors.easyRequestPercent)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700"
                />
                {assumptionErrors.easyRequestPercent && (
                  <p role="alert" className="mt-1 text-xs text-rose-700">
                    {assumptionErrors.easyRequestPercent}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="assumption-deepseek-offpeak"
                  className="block text-xs font-medium text-slate-800"
                >
                  DeepSeek off-peak UTC schedulability (%)
                </label>
                <input
                  id="assumption-deepseek-offpeak"
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={draftStrings.deepseekOffPeakSharePercent}
                  onChange={(e) =>
                    handleDraftChange(
                      "deepseekOffPeakSharePercent",
                      e.target.value,
                    )
                  }
                  aria-invalid={Boolean(
                    assumptionErrors.deepseekOffPeakSharePercent,
                  )}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700"
                />
                {assumptionErrors.deepseekOffPeakSharePercent && (
                  <p role="alert" className="mt-1 text-xs text-rose-700">
                    {assumptionErrors.deepseekOffPeakSharePercent}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="assumption-storage-hours"
                  className="block text-xs font-medium text-slate-800"
                >
                  Explicit cache storage duration (hours/mo)
                </label>
                <input
                  id="assumption-storage-hours"
                  type="number"
                  min={0}
                  max={744}
                  step={1}
                  value={draftStrings.cacheStorageHoursPerMonth}
                  onChange={(e) =>
                    handleDraftChange(
                      "cacheStorageHoursPerMonth",
                      e.target.value,
                    )
                  }
                  aria-invalid={Boolean(
                    assumptionErrors.cacheStorageHoursPerMonth,
                  )}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700"
                />
                {assumptionErrors.cacheStorageHoursPerMonth && (
                  <p role="alert" className="mt-1 text-xs text-rose-700">
                    {assumptionErrors.cacheStorageHoursPerMonth}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleResetAssumptions}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset assumptions to defaults
              </button>
            </div>
          </div>
        </div>

        {hasInvalidAssumptions ? (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          >
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Results paused — fix invalid assumption inputs
              </p>
              <p className="mt-0.5 text-xs text-rose-800">
                Enter valid numbers in Advanced Assumptions (or reset defaults)
                to refresh calculations cleanly without displaying stale totals.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* 4 Primary KPI Cards (container-responsive so narrow columns never overflow) */}
            <div className="@container mt-6">
              <dl className="grid grid-cols-1 gap-4 @md:grid-cols-2 @5xl:grid-cols-4">
                <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Current monthly cost
                  </dt>
                  <dd className="mt-1.5 wrap-anywhere text-lg font-semibold leading-tight tabular-nums text-slate-900 sm:text-xl">
                    {formatPicoUsdForDisplay(result.baselineMonthlyCostPicoUsd)}
                  </dd>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Optimized monthly cost
                  </dt>
                  <dd className="mt-1.5 wrap-anywhere text-lg font-semibold leading-tight tabular-nums text-slate-900 sm:text-xl">
                    {formatPicoUsdForDisplay(result.optimizedMonthlyCostPicoUsd)}
                  </dd>
                </div>

                <div className="min-w-0 rounded-xl border border-teal-200 bg-teal-50/70 p-4">
                  <dt className="text-xs font-medium uppercase tracking-wider text-teal-800">
                    Estimated monthly savings
                  </dt>
                  <dd className="mt-1.5 flex flex-wrap items-baseline gap-2 wrap-anywhere text-lg font-semibold leading-tight tabular-nums text-teal-900 sm:text-xl">
                    <span>
                      {formatPicoUsdForDisplay(result.monthlySavingsPicoUsd)}
                    </span>
                    <Badge variant="teal">
                      {result.savingsPercentage.toFixed(1)}%
                    </Badge>
                  </dd>
                </div>

                <div className="min-w-0 rounded-xl border border-teal-200 bg-teal-50/70 p-4">
                  <dt className="text-xs font-medium uppercase tracking-wider text-teal-800">
                    Estimated annual savings
                  </dt>
                  <dd className="mt-1.5 wrap-anywhere text-lg font-semibold leading-tight tabular-nums text-teal-900 sm:text-xl">
                    {formatPicoUsdForDisplay(result.annualSavingsPicoUsd)}
                  </dd>
                </div>
              </dl>
            </div>

            {isZeroSavings && (
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                  aria-hidden="true"
                />
                <p>
                  No verified cost reductions apply under your current model,
                  quality tier, and prefix/batch shares ($0.00 primary savings).
                  Inspect per-workload reasons, separate provisional options, or
                  the illustrative committed-capacity scenario below.
                </p>
              </div>
            )}

            {/* Strategy Breakdown & Reconciliation */}
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Optimization strategy breakdown (reconciled incremental savings)
                </h3>
                <span className="text-xs text-slate-500">
                  Downgrade &amp; Routing are mutually exclusive
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {strategyRows.map((row) => (
                  <div
                    key={row.id}
                    className="min-w-0 rounded-lg border border-slate-200 bg-white p-3"
                  >
                    <dt className="text-xs font-medium text-slate-600">
                      {row.label}
                    </dt>
                    <dd className="mt-1 wrap-anywhere text-base font-semibold tabular-nums text-slate-900">
                      {formatPicoUsdForDisplay(row.value)}
                    </dd>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {row.note}
                    </p>
                  </div>
                ))}
              </dl>

              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Total incremental contributions equal{" "}
                <strong className="tabular-nums text-slate-900">
                  {formatPicoUsdForDisplay(result.monthlySavingsPicoUsd)}
                </strong>{" "}
                / month (exact baseline minus optimized cost; provisional and
                committed-capacity amounts are excluded).
              </p>
            </div>

            {result.provisionalAdditionalMonthlySavingsPicoUsd > 0n && (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs leading-relaxed text-amber-950">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <p>
                  <strong>Separate provisional opportunities:</strong> Models with
                  provisional task evidence or unverified output limits could save
                  up to{" "}
                  <strong className="tabular-nums">
                    {formatPicoUsdForDisplay(
                      result.provisionalAdditionalMonthlySavingsPicoUsd,
                    )}
                    /mo
                  </strong>{" "}
                  additional beyond the verified plan above. They are excluded from
                  primary savings totals until verified.
                </p>
              </div>
            )}

            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              {result.pipelineOrderDisclosure} Estimates use average token counts
              and verified list prices; benchmark tiers never guarantee identical
              production quality—always evaluate before migrating traffic.
            </p>
          </>
        )}
      </div>

      {!hasInvalidAssumptions && (
        <>
          {/* Per-workload breakdown */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              Per-workload optimization breakdown ({result.workloads.length})
            </h2>
            {result.workloads.map((w, idx) => (
              <WorkloadResultCard key={w.workloadId} workload={w} index={idx} />
            ))}
          </div>

          {/* Separate Illustrative Meterline Committed Capacity Scenario */}
          <section
            aria-labelledby="committed-capacity-heading"
            className="rounded-2xl border border-amber-200 bg-amber-50/50 p-6 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="amber">
                Illustrative Meterline Scenario — Not a Commercial Provider Offer
              </Badge>
              <span className="text-xs font-medium text-amber-900">
                Does not stack with primary token optimizations
              </span>
            </div>

            <h3
              id="committed-capacity-heading"
              className="mt-3 text-lg font-semibold text-slate-900"
            >
              {cc.scenarioLabel}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {cc.eligibilityNotes}
            </p>

            <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-amber-200/80 bg-white p-3.5">
                <dt className="text-xs font-medium text-slate-500">
                  Eligible list-price baseline
                </dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-slate-900">
                  {formatPicoUsdForDisplay(cc.eligibleListPriceMonthlyPicoUsd)}/mo
                </dd>
              </div>
              <div className="rounded-xl border border-amber-200/80 bg-white p-3.5">
                <dt className="text-xs font-medium text-slate-500">
                  Hypothetical 20% discount
                </dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-amber-900">
                  -{formatPicoUsdForDisplay(cc.monthlyDiscountPicoUsd)}/mo
                </dd>
              </div>
              <div className="rounded-xl border border-amber-200/80 bg-white p-3.5">
                <dt className="text-xs font-medium text-slate-500">
                  Est. committed monthly cost
                </dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-slate-900">
                  {formatPicoUsdForDisplay(cc.monthlyCommittedCostPicoUsd)}/mo
                </dd>
              </div>
              <div className="rounded-xl border border-amber-200/80 bg-white p-3.5">
                <dt className="text-xs font-medium text-slate-500">
                  Annualized commitment savings
                </dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-slate-900">
                  {formatPicoUsdForDisplay(cc.annualDiscountPicoUsd)}/yr
                </dd>
              </div>
            </dl>
          </section>

          <SavingsCharts result={result} />

          <SaveAndSharePanel
            result={result}
            workloads={workloads}
            assumptions={assumptions}
          />

          <MeterlineCtaCard result={result} />
        </>
      )}
    </section>
  );
}
