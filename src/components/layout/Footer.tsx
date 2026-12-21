import Link from "next/link";
import { Terminal } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
          <div className="max-w-sm">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
                <Terminal className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-base font-semibold tracking-tight text-slate-900">
                TokenWise
              </span>
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Deterministic LLM API cost analysis and optimization planning,
              built for Meterline. Zero API credentials required.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Product
              </h2>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                <li>
                  <Link
                    href="/calculator"
                    prefetch={false}
                    className="hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    Workload Calculator
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#how-it-works"
                    className="hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    How it works
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#strategies"
                    className="hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    Savings strategies
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Methodology
              </h2>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                <li>
                  <Link
                    href="/#providers"
                    className="hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    Supported providers
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#privacy"
                    className="hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    Privacy &amp; accuracy
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#faq"
                    className="hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Build Phase
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Day 1 foundation: verified 21-model pricing catalog (2026-12-17)
                and validated workload intake. Cost engine ships Day 2.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>TokenWise — LLM Cost Optimizer (Meterline). Independent rate-card research.</p>
          <p>No provider partnerships or customer endorsements claimed.</p>
        </div>
      </div>
    </footer>
  );
}
