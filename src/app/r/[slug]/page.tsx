import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarCheck2, ShieldCheck } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { loadSecurityConfig } from "@/lib/security/config";
import { createSupabaseReportStore } from "@/lib/security/report-store";
import {
  ShareSlugSchema,
  type SavedPublicReport,
} from "@/lib/validation/report";

export const dynamic = "force-dynamic";

function fmtUsd(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function loadPublicReport(slug: string): Promise<SavedPublicReport | null> {
  const parsed = ShareSlugSchema.safeParse(slug);
  if (!parsed.success) {
    return null;
  }
  try {
    const cfg = loadSecurityConfig();
    const store = createSupabaseReportStore(cfg);
    return await store.getPublicReport(parsed.data);
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const report = await loadPublicReport(slug);
  if (!report) {
    return {
      title: "Report not found — TokenWise",
      robots: {
        index: false,
        follow: false,
      },
    };
  }
  const s = report.snapshot;
  return {
    title: `${report.title} — TokenWise`,
    description: `Estimated savings of ${fmtUsd(s.monthlySavingsUsd)}/mo (${s.savingsPercentage.toFixed(1)}%) across ${report.workloadCount} LLM workload(s).`,
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      title: `${report.title} — TokenWise`,
      description: `Save an estimated ${fmtUsd(s.annualSavingsUsd)}/yr (${s.savingsPercentage.toFixed(1)}%) across ${report.workloadCount} workload(s).`,
      type: "article",
    },
  };
}

export default async function PublicReportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const report = await loadPublicReport(slug);
  if (!report) {
    notFound();
  }

  const { snapshot: s } = report;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Shared public snapshot — no personal data included
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              {report.title}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>{report.workloadCount} workload(s) analyzed</span>
              {report.pricingVerifiedAt && (
                <span className="inline-flex items-center gap-1">
                  <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Pricing verified {report.pricingVerifiedAt}
                </span>
              )}
              <span>Saved {new Date(report.createdAt).toUTCString()}</span>
            </p>
          </div>

          <Link
            href="/calculator"
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
          >
            Calculate your own
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <section
          aria-label="Savings summary"
          className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Current monthly cost
            </p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900">
              {fmtUsd(s.baselineMonthlyCostUsd)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Optimized monthly cost
            </p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900">
              {fmtUsd(s.optimizedMonthlyCostUsd)}
            </p>
          </div>
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 shadow-2xs">
            <p className="text-xs font-medium uppercase tracking-wider text-teal-900">
              Est. monthly savings
            </p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-teal-900">
              {fmtUsd(s.monthlySavingsUsd)}
            </p>
            <p className="mt-0.5 text-xs font-medium text-teal-800">
              {s.savingsPercentage.toFixed(1)}% reduction
            </p>
          </div>
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 shadow-2xs">
            <p className="text-xs font-medium uppercase tracking-wider text-teal-900">
              Est. annual savings
            </p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-teal-900">
              {fmtUsd(s.annualSavingsUsd)}
            </p>
          </div>
        </section>

        <section
          aria-labelledby="public-strategies-heading"
          className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
        >
          <h2
            id="public-strategies-heading"
            className="text-base font-semibold text-slate-900"
          >
            Reconciled strategy breakdown (monthly)
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {s.strategies.map((st) => (
              <div
                key={st.label}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <p className="text-xs font-medium text-slate-600">{st.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                  {fmtUsd(st.monthlySavingsUsd)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="public-workloads-heading"
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
        >
          <h2
            id="public-workloads-heading"
            className="text-base font-semibold text-slate-900"
          >
            Workload comparison
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Workload</th>
                  <th className="py-2 pr-3 font-medium">Current → Recommended</th>
                  <th className="py-2 pr-3 text-right font-medium">Current / mo</th>
                  <th className="py-2 pr-3 text-right font-medium">Optimized / mo</th>
                  <th className="py-2 text-right font-medium">Savings / mo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {s.workloads.map((w, idx) => (
                  <tr key={`${w.label}-${idx}`}>
                    <td className="py-3 pr-3 font-medium text-slate-900">
                      {w.label}
                    </td>
                    <td className="py-3 pr-3 text-slate-600">
                      {w.originalModel} → {w.recommendedModel}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums text-slate-900">
                      {fmtUsd(w.baselineMonthlyCostUsd)}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums text-slate-900">
                      {fmtUsd(w.optimizedMonthlyCostUsd)}
                    </td>
                    <td className="py-3 text-right font-semibold tabular-nums text-teal-800">
                      {fmtUsd(w.monthlySavingsUsd)} ({w.savingsPercentage.toFixed(1)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="mt-6 rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600">
          <strong>Disclaimer:</strong> {s.disclaimer} Hypothetical Meterline 20%
          committed-capacity benchmark ({fmtUsd(s.committedCapacityDiscountUsd)}/mo)
          is illustrative and separate from primary optimization savings.
        </p>
      </main>

      <Footer />
    </div>
  );
}
