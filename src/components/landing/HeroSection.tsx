import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden border-b border-slate-200/80 bg-white"
    >
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-20 sm:pt-20 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="teal" className="mb-6">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Deterministic rate-card analysis • 21 verified models
          </Badge>

          <h1
            id="hero-heading"
            className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl"
          >
            Spend less on LLMs. Build more.
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Discover cheaper models, smarter pricing strategies, and potential
            API savings without compromising your workload&apos;s quality
            requirements.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <Link
              href="/calculator"
              prefetch={false}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:w-auto"
            >
              Calculate my savings
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/#how-it-works"
              className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:w-auto"
            >
              How it works
            </Link>
          </div>

          <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600">
            <li className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="h-3.5 w-3.5 text-teal-700"
                aria-hidden="true"
              />
              No API keys or account required
            </li>
            <li className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="h-3.5 w-3.5 text-teal-700"
                aria-hidden="true"
              />
              Official pricing verified 2026-12-18
            </li>
            <li className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="h-3.5 w-3.5 text-teal-700"
                aria-hidden="true"
              />
              Zero LLM guesswork in financial math
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
