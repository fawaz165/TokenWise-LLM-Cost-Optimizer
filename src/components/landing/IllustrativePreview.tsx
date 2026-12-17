import { ArrowDownRight, Info, Layers } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

export function IllustrativePreview() {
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
              Illustrative Example Only — Not Verified Customer Results
            </Badge>
            <h2
              id="preview-heading"
              className="mt-3 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl"
            >
              Sample workload breakdown preview
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Hypothetical scenario showing how the upcoming Day 2 cost engine
              will decompose model selection, prompt caching, and batching.
            </p>
          </div>
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-left md:text-right">
            <p className="text-xs font-medium uppercase tracking-wider text-teal-800">
              Example Potential Reduction
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-2xl font-semibold tabular-nums text-teal-900">
              <ArrowDownRight className="h-5 w-5 text-teal-700" aria-hidden="true" />
              Illustration: $11,600 → $1,190 / mo
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Example Input Workload
            </div>
            <p className="mt-2 text-base font-semibold text-slate-900">
              Support Ticket Classification &amp; Routing
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Volume</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  2,000,000 req / mo
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Avg tokens (in / out)</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  1,200 / 100
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Repeated prefix</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  70% (system + taxonomy)
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-600">Quality requirement</dt>
                <dd className="font-medium text-slate-900">
                  Good enough (capable)
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Example Unoptimized Baseline
            </p>
            <p className="mt-2 text-base font-semibold text-slate-900">
              Frontier Model (No Caching / Sync)
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              2.4B input tokens at $4.00/1M ($9,600) plus 200M output tokens
              at $10.00–$20.00/1M illustrates how defaulting routine
              classification to a flagship tier inflates monthly API spend.
            </p>
            <p className="mt-4 text-xs text-slate-500">
              Example baseline: ~$11,600/month (hypothetical math).
            </p>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              Example Strategy Stack (Day 2 Engine)
            </p>
            <p className="mt-2 text-base font-semibold text-slate-900">
              Task-Matched Tier + Prefix Caching + Batching
            </p>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              <li className="flex justify-between gap-3">
                <span>1. Task-specific model downgrade</span>
                <span className="font-medium text-teal-800">Primary lever</span>
              </li>
              <li className="flex justify-between gap-3">
                <span>2. Repeated prefix caching (70%)</span>
                <span className="font-medium text-teal-800">Input cut</span>
              </li>
              <li className="flex justify-between gap-3">
                <span>3. Async batch / off-peak window</span>
                <span className="font-medium text-teal-800">Up to 50%</span>
              </li>
            </ul>
            <p className="mt-4 text-xs text-slate-600">
              Illustrative figure only; actual Day 2 calculations run
              deterministically per provider&apos;s exact rules.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
