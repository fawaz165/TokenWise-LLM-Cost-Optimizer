import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { WorkloadCalculator } from "@/components/calculator/WorkloadCalculator";
import { WorkloadGlossary } from "@/components/calculator/WorkloadGlossary";

export const metadata: Metadata = {
  title: "Workload Calculator — TokenWise",
  description:
    "Define and validate your monthly LLM API workloads locally before running deterministic cost and savings optimization.",
};

export default function CalculatorPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <a
        href="#calculator-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to calculator
      </a>

      <Navbar />

      <main
        id="calculator-main"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12 lg:px-8"
      >
        <div className="max-w-3xl">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Workload calculator
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Enter your LLM usage to review request and token volumes. Valid
            edits are saved in this browser.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          <div className="min-w-0 lg:col-span-8">
            <WorkloadCalculator />
          </div>
          <div className="lg:col-span-4 lg:sticky lg:top-24">
            <WorkloadGlossary />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
