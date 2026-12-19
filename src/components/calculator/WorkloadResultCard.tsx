import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { formatPicoUsdForDisplay } from "@/lib/engine/precision";
import {
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "@/lib/validation/workload";
import type { WorkloadOptimizationResult } from "@/types/optimization";
import { Badge } from "@/components/ui/Badge";

const TASK_LABELS = new Map(TASK_TYPE_OPTIONS.map((t) => [t.value, t.label]));
const QUALITY_LABELS = new Map(
  QUALITY_REQUIREMENT_OPTIONS.map((q) => [q.value, q.label]),
);

const TIER_LABELS: Record<string, string> = {
  frontier: "Frontier",
  capable: "Capable",
  economy: "Economy",
};

interface WorkloadResultCardProps {
  workload: WorkloadOptimizationResult;
  index: number;
}

export function WorkloadResultCard({
  workload,
  index,
}: WorkloadResultCardProps) {
  const { recommendationSummary: rec } = workload;
  const switchedModel = workload.allocationPlan === "model_downgrade";
  const routedTraffic = workload.allocationPlan === "multi_tier_routing";

  return (
    <article
      aria-labelledby={`result-workload-${workload.workloadId}`}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id={`result-workload-${workload.workloadId}`}
              className="text-base font-semibold text-slate-900"
            >
              {workload.workloadName && workload.workloadName.length > 0
                ? workload.workloadName
                : `Workload ${index + 1}`}
            </h3>
            <span className="font-mono text-xs text-slate-500">
              ({workload.workloadId})
            </span>
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <span>
              Current: <strong className="text-slate-900">{workload.originalDisplayName}</strong>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>
              {switchedModel ? (
                <>
                  Recommended:{" "}
                  <strong className="text-teal-800">
                    {workload.primaryTargetDisplayName}
                  </strong>
                </>
              ) : routedTraffic ? (
                <>
                  Routed:{" "}
                  <strong className="text-teal-800">
                    {workload.routingScenario.easyRequestPercent}%{" "}
                    {workload.routingScenario.targetDisplayName}
                  </strong>{" "}
                  + {100 - workload.routingScenario.easyRequestPercent}% retained
                </>
              ) : (
                <>
                  Plan:{" "}
                  <strong className="text-slate-900">
                    Retain {workload.originalDisplayName}
                  </strong>
                </>
              )}
            </span>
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

      {rec.qualityMismatchWarning && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950"
        >
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">Quality requirement mismatch</p>
            <p className="mt-0.5">{rec.qualityMismatchWarning}</p>
          </div>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <dt className="text-xs font-medium text-slate-500">
            Current monthly cost
          </dt>
          <dd className="mt-1 wrap-anywhere text-base font-semibold tabular-nums text-slate-900 sm:text-lg">
            {formatPicoUsdForDisplay(workload.baselineMonthlyCostPicoUsd)}
          </dd>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <dt className="text-xs font-medium text-slate-500">
            Optimized monthly cost
          </dt>
          <dd className="mt-1 wrap-anywhere text-base font-semibold tabular-nums text-slate-900 sm:text-lg">
            {formatPicoUsdForDisplay(workload.optimizedMonthlyCostPicoUsd)}
          </dd>
        </div>
        <div className="min-w-0 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5">
          <dt className="text-xs font-medium text-teal-800">Monthly savings</dt>
          <dd className="mt-1 flex flex-wrap items-baseline gap-2 wrap-anywhere text-base font-semibold tabular-nums text-teal-900 sm:text-lg">
            <span>{formatPicoUsdForDisplay(workload.monthlySavingsPicoUsd)}</span>
            <span className="text-xs font-medium text-teal-700">
              ({workload.savingsPercentage.toFixed(1)}%)
            </span>
          </dd>
        </div>
      </dl>

      {/* Recommendation reason & trade-offs */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4 text-xs leading-relaxed text-slate-700">
        {rec.recommendedModel && workload.allocationPlan === "model_downgrade" ? (
          <>
            <p className="font-semibold text-slate-900">
              Why {workload.primaryTargetDisplayName} is recommended
            </p>
            <p className="mt-1">{rec.recommendedModel.reason}</p>
            <p className="mt-2 text-slate-600">
              <strong className="text-slate-800">Quality &amp; migration trade-offs:</strong>{" "}
              {rec.recommendedModel.qualityTradeOffs}{" "}
              {rec.recommendedModel.migrationConsiderations}
            </p>
          </>
        ) : (
          <>
            <p className="font-semibold text-slate-900">
              Why {workload.originalDisplayName} is retained for primary traffic
            </p>
            <p className="mt-1">
              {rec.fewerAlternativesReason ??
                workload.rejectedStrategies.find(
                  (r) => r.strategyId === "model_downgrade",
                )?.reason ??
                "Retaining the current model provides the best verified baseline or post-optimization cost."}
            </p>
          </>
        )}
      </div>

      {/* Applied vs rejected strategies */}
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-800">
            Applied optimizations ({workload.appliedStrategies.length})
          </h4>
          {workload.appliedStrategies.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">
              No primary optimization strategies produced verified net savings for
              this workload.
            </p>
          ) : (
            <ul className="mt-2 space-y-2.5">
              {workload.appliedStrategies.map((strategy) => (
                <li
                  key={strategy.strategyId}
                  className="rounded-lg border border-teal-200 bg-teal-50/40 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-teal-700"
                        aria-hidden="true"
                      />
                      {strategy.label}
                    </span>
                    <span className="font-semibold tabular-nums text-teal-800">
                      -{formatPicoUsdForDisplay(strategy.incrementalMonthlySavingsPicoUsd)}
                      /mo
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{strategy.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Not applied / rejected ({workload.rejectedStrategies.length})
          </h4>
          <ul className="mt-2 space-y-2">
            {workload.rejectedStrategies.map((rej) => (
              <li
                key={rej.strategyId}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <p className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  <XCircle
                    className="h-3.5 w-3.5 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  {rej.label}
                </p>
                <p className="mt-1 text-slate-600">{rej.reason}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Alternative model recommendations (up to 3) */}
      <div className="mt-5 border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Eligible model alternatives (up to 3)
          </h4>
          {rec.provisionalAdditionalMonthlySavingsPicoUsd > 0n &&
            rec.bestProvisionalAlternative && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                <Info className="h-3 w-3" aria-hidden="true" />
                Separate provisional upside: +
                {formatPicoUsdForDisplay(
                  rec.provisionalAdditionalMonthlySavingsPicoUsd,
                )}
                /mo ({rec.bestProvisionalAlternative.displayName})
              </span>
            )}
        </div>

        {rec.alternatives.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            {rec.fewerAlternativesReason ??
              "No strictly cheaper eligible alternatives exist for this task and quality requirement."}
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rec.alternatives.map((alt) => {
              const isVerified = alt.recommendationConfidence === "verified";
              return (
                <div
                  key={`${alt.providerId}:${alt.modelId}`}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-xs ${
                    isVerified
                      ? "border-slate-200 bg-white"
                      : "border-amber-200 bg-amber-50/40"
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Badge variant={isVerified ? "teal" : "amber"}>
                        {isVerified ? "Verified" : "Provisional"}
                      </Badge>
                      <span className="font-medium text-slate-600">
                        {TIER_LABELS[alt.taskQualityTier] ?? alt.taskQualityTier}
                      </span>
                    </div>
                    <p className="mt-2 font-semibold text-slate-900">
                      {alt.displayName}
                    </p>
                    <p className="text-slate-500">
                      {alt.providerDisplayName} •{" "}
                      {alt.evidenceStatus === "evidence_backed"
                        ? "Evidence-backed"
                        : "Provisional evidence"}
                    </p>
                  </div>

                  <div className="mt-3 border-t border-slate-100 pt-2.5">
                    <div className="flex justify-between gap-2 tabular-nums">
                      <span className="text-slate-500">Est. list cost</span>
                      <span className="font-semibold text-slate-900">
                        {formatPicoUsdForDisplay(alt.estimatedMonthlyCostPicoUsd)}
                        /mo
                      </span>
                    </div>
                    <div className="mt-1 flex justify-between gap-2 tabular-nums">
                      <span className="text-slate-500">vs. current</span>
                      <span className="font-semibold text-teal-800">
                        -{formatPicoUsdForDisplay(alt.monthlySavingsPicoUsd)} (
                        {alt.savingsPercentage.toFixed(1)}%)
                      </span>
                    </div>
                    <p className="mt-2 text-slate-600">{alt.qualityTradeOffs}</p>
                    {!alt.outputLimitVerified && (
                      <p className="mt-1 inline-flex items-start gap-1 text-amber-800">
                        <AlertTriangle
                          className="mt-0.5 h-3 w-3 shrink-0"
                          aria-hidden="true"
                        />
                        Max output limit unverified (excluded from primary auto-apply).
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}
