import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function FinalCtaSection() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8"
    >
      <div className="rounded-2xl bg-slate-900 px-6 py-12 text-center shadow-sm sm:px-12 sm:py-16">
        <h2
          id="final-cta-heading"
          className="mx-auto max-w-2xl text-2xl font-semibold tracking-tight text-white sm:text-3xl"
        >
          Ready to structure your LLM workloads for optimization?
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
          Start with your real monthly request volume, token lengths, and
          quality tolerance—no API keys or sign-up required.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/calculator"
            prefetch={false}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 sm:w-auto"
          >
            Calculate my savings
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/calculator#workload-entries"
            prefetch={false}
            className="inline-flex w-full items-center justify-center rounded-lg border border-slate-700 px-6 py-3 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 sm:w-auto"
          >
            Try the example workload
          </Link>
        </div>
      </div>
    </section>
  );
}
