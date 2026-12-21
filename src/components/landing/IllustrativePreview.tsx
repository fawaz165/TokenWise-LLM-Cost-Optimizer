import Link from "next/link";
import { ArrowDownRight, ArrowRight, Info, Layers } from "lucide-react";
import { optimizeWorkload } from "@/lib/engine/optimization";
import { formatPicoUsdForDisplay } from "@/lib/engine/precision";
import { EXAMPLE_WORKLOADS, formatWholeNumber } from "@/lib/utils/workloads";
import { Badge } from "@/components/ui/Badge";

export function IllustrativePreview() {
  const sampleWorkload = EXAMPLE_WORKLOADS[0]!;
  const optimization = optimizeWorkload(sampleWorkload);

  if (!optimization.ok) {
    return null;
  }

  const res = optimization.data;
  const baselineFormatted = formatPicoUsdForDisplay(
    res.baselineMonthlyCostPicoUsd,
  );
  const optimizedFormatted = formatPicoUsdForDisplay(
    res.optimizedMonthlyCostPicoUsd,
  );
  const savingsFormatted = formatPicoUsdForDisplay(res.monthlySavingsPicoUsd);

  return (
    <section
      aria-labelledby="preview-heading"
      className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-center">
          <div>
            <Badge variant="amber">
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              Illustrative Engine Example — Not Verified Customer Results
            </Badge>
            <h2
              id="preview-heading"
              className="mt-3 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl"
            >
              Reproducible sample optimization breakdown
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Computed directly by TokenWise&apos;s deterministic engine for a
              single illustrative support-triage workload (
              {res.pricingVerificationDates.join(", ")} rates).
            </p>
          </div>
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-left md:text-right">
            <p className="text-xs font-medium uppercase tracking-wider text-teal-800">
              Illustrative Engine Output ({res.savingsPercentage.toFixed(1)}% off)
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-xl font-semibold tabular-nums text-teal-900 sm:text-2xl">
              <ArrowDownRight
                className="h-5 w-5 text-teal-700"
                aria-hidden="true"
              />
              {baselineFormatted} → {optimizedFormatted} / mo
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Illustrative Input Workload
            </div>
            <p className="mt-2 text-base font-semibold text-slate-900">
              Support Ticket Triage{" "}
              <code className="font-mono text-xs font-normal text-slate-600">
                ({sampleWorkload.id})
              </code>
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Volume</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  {formatWholeNumber(sampleWorkload.requestsPerMonth)} req / mo
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Avg tokens (in / out)</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  {formatWholeNumber(sampleWorkload.avgInputTokens)} /{" "}
                  {formatWholeNumber(sampleWorkload.avgOutputTokens)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Prefix / Batch-eligible</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  {sampleWorkload.repeatedPrefixPercent}% /{" "}
                  {sampleWorkload.batchEligiblePercent}%
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Quality requirement</dt>
                <dd className="font-medium text-slate-900">
                  Cheapest that works (Economy+)
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Unoptimized Baseline ({res.originalDisplayName})
            </p>
            <p className="mt-2 text-base font-semibold text-slate-900">
              {baselineFormatted} / month on-demand
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              2.4B input tokens at $8.00/1M ($19,200) plus 240M output tokens at
              $40.00/1M ($9,600) illustrates how running routine ticket
              classification on a flagship model inflates monthly spend.
            </p>
            <p className="mt-4 text-xs text-slate-500">
              Baseline on-demand estimate; no caching or batch applied.
            </p>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              Deterministic Strategy Stack ({res.primaryTargetDisplayName})
            </p>
            <p className="mt-2 text-base font-semibold text-slate-900">
              Saves {savingsFormatted} / month ({optimizedFormatted} / mo total)
            </p>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {res.appliedStrategies.map((strategy) => (
                <li
                  key={strategy.strategyId}
                  className="flex justify-between gap-3"
                >
                  <span>{strategy.label}</span>
                  <span className="shrink-0 font-medium tabular-nums text-teal-800">
                    -
                    {formatPicoUsdForDisplay(
                      strategy.incrementalMonthlySavingsPicoUsd,
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>Assumes 80% warm cache hits; evals required first.</span>
              <Link
                href="/calculator#workload-entries"
                prefetch={false}
                className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                Reproduce in calculator
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
