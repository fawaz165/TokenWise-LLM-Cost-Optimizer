import { useEffect, useRef } from "react";
import { AlertCircle, Calculator } from "lucide-react";
import { getModelById, getProviderById } from "@/lib/pricing/catalog";
import {
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "@/lib/validation/workload";
import { formatWholeNumber } from "@/lib/utils/workloads";
import type { BaselineEngineIssue } from "@/types/engine";
import type { WorkloadList } from "@/types/workload";
import { Badge } from "@/components/ui/Badge";

interface WorkloadSummaryReviewProps {
  workloads: WorkloadList;
  onCalculateSavings: () => void;
  hasResults: boolean;
  engineIssues?: readonly BaselineEngineIssue[];
}

const TASK_LABELS = new Map(
  TASK_TYPE_OPTIONS.map((item) => [item.value, item.label]),
);
const QUALITY_LABELS = new Map(
  QUALITY_REQUIREMENT_OPTIONS.map((item) => [item.value, item.label]),
);

export function WorkloadSummaryReview({
  workloads,
  onCalculateSavings,
  hasResults,
  engineIssues = [],
}: WorkloadSummaryReviewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [workloads]);

  const totalMonthlyRequests = workloads.reduce(
    (sum, w) => sum + w.requestsPerMonth,
    0,
  );
  const totalMonthlyInputTokens = workloads.reduce(
    (sum, w) => sum + BigInt(w.requestsPerMonth) * BigInt(w.avgInputTokens),
    0n,
  );
  const totalMonthlyOutputTokens = workloads.reduce(
    (sum, w) => sum + BigInt(w.requestsPerMonth) * BigInt(w.avgOutputTokens),
    0n,
  );

  return (
    <section
      aria-labelledby="review-heading"
      className="mt-8 wrap-anywhere rounded-2xl border border-teal-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
        <h2
          id="review-heading"
          ref={headingRef}
          tabIndex={-1}
          className="scroll-mt-24 text-xl font-semibold tracking-tight text-slate-900"
        >
          Validated workloads ({workloads.length})
        </h2>

        <button
          type="button"
          onClick={onCalculateSavings}
          className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:w-auto"
        >
          <Calculator className="h-4 w-4 text-teal-400" aria-hidden="true" />
          {hasResults ? "Recalculate savings" : "Calculate savings"}
        </button>
      </div>

      {engineIssues.length > 0 && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
        >
          <p className="inline-flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
            Calculation blocked by model or limit checks
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-800">
            {engineIssues.map((issue, i) => (
              <li key={`${issue.code}-${i}`}>{issue.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Monthly Requests
          </p>
          <p className="mt-1.5 text-lg font-semibold tracking-tight tabular-nums text-slate-900 sm:text-xl">
            {formatWholeNumber(totalMonthlyRequests)}
            <span className="mt-0.5 block text-xs font-medium text-slate-500">
              requests / month
            </span>
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Monthly Input Volume
          </p>
          <p className="mt-1.5 text-lg font-semibold tracking-tight tabular-nums text-slate-900 sm:text-xl">
            {totalMonthlyInputTokens.toLocaleString("en-US")}
            <span className="mt-0.5 block text-xs font-medium text-slate-500">
              tokens
            </span>
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Monthly Output Volume
          </p>
          <p className="mt-1.5 text-lg font-semibold tracking-tight tabular-nums text-slate-900 sm:text-xl">
            {totalMonthlyOutputTokens.toLocaleString("en-US")}
            <span className="mt-0.5 block text-xs font-medium text-slate-500">
              tokens
            </span>
          </p>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {workloads.map((workload, idx) => {
          const provider = getProviderById(workload.providerId);
          const model = getModelById(workload.providerId, workload.modelId);
          const monthlyInput =
            workload.requestsPerMonth * workload.avgInputTokens;
          const monthlyOutput =
            workload.requestsPerMonth * workload.avgOutputTokens;

          return (
            <article
              key={workload.id}
              className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {workload.name && workload.name.length > 0
                      ? workload.name
                      : `Workload ${idx + 1}`}{" "}
                    <span className="font-mono text-xs font-normal text-slate-500">
                      ({workload.id})
                    </span>
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {provider?.displayName ?? workload.providerId} •{" "}
                    {model?.displayName ?? workload.modelId} (
                    <code>{workload.modelId}</code>)
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant="neutral">
                    {TASK_LABELS.get(workload.taskType) ?? workload.taskType}
                  </Badge>
                  <Badge variant="teal">
                    {QUALITY_LABELS.get(workload.qualityRequirement) ??
                      workload.qualityRequirement}
                  </Badge>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-slate-500">Requests / mo</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                    {formatWholeNumber(workload.requestsPerMonth)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Avg tokens (in / out)</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                    {formatWholeNumber(workload.avgInputTokens)} /{" "}
                    {formatWholeNumber(workload.avgOutputTokens)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Repeated prefix / Batch</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                    {workload.repeatedPrefixPercent}% /{" "}
                    {workload.batchEligiblePercent}%
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Monthly token volume</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                    {formatWholeNumber(monthlyInput)} in /{" "}
                    {formatWholeNumber(monthlyOutput)} out
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
    </section>
  );
}
