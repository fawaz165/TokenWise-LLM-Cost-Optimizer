"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import { formatPicoUsdForDisplay } from "@/lib/engine/precision";
import { LeadCaptureSchema } from "@/lib/validation/lead";
import type { PortfolioOptimizationResult } from "@/types/optimization";

interface MeterlineCtaCardProps {
  result: PortfolioOptimizationResult;
}

export function MeterlineCtaCard({ result }: MeterlineCtaCardProps) {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [status, setStatus] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting") return;

    const candidate = {
      email,
      ...(company.trim() ? { company: company.trim() } : {}),
      marketingConsent,
      workloadCount: result.workloads.length,
      estimatedMonthlySavingsUsd: Math.max(0, result.monthlySavingsUsd),
    };

    const parsed = LeadCaptureSchema.safeParse(candidate);
    if (!parsed.success) {
      setStatus("error");
      setFeedback(
        parsed.error.issues[0]?.message ?? "Please check your email address.",
      );
      return;
    }

    setStatus("submitting");
    setFeedback(null);

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
      } | null;

      if (!response.ok || !body?.ok) {
        setStatus("error");
        setFeedback(
          body?.error?.message ??
            "Could not save your request right now. Please try again later.",
        );
        return;
      }

      setStatus("success");
      setFeedback(
        "Thanks — your optimization review request has been saved. Meterline can follow up with tailored next steps.",
      );
      setEmail("");
      setCompany("");
      setMarketingConsent(false);
    } catch {
      setStatus("error");
      setFeedback(
        "Network error while sending your request. Your calculated savings remain available above.",
      );
    }
  }

  return (
    <section
      aria-labelledby="meterline-cta-heading"
      className="mt-8 rounded-2xl border border-slate-200 bg-slate-900 p-6 text-white shadow-sm sm:p-7"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-400">
            Meterline Advisory
          </p>
          <h3
            id="meterline-cta-heading"
            className="mt-1.5 text-xl font-semibold tracking-tight text-white"
          >
            Turn {formatPicoUsdForDisplay(result.annualSavingsPicoUsd)}/yr of
            estimated savings into a production rollout plan
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Request a follow-up review from Meterline covering evaluation
            harnesses, prompt caching rollout, and batch scheduling. No raw
            prompts are attached to this form.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="w-full max-w-md space-y-3 rounded-xl border border-slate-700 bg-slate-800/80 p-4"
        >
          <div>
            <label
              htmlFor="meterline-lead-email"
              className="block text-xs font-medium text-slate-200"
            >
              Work email <span className="text-rose-400">*</span>
            </label>
            <input
              id="meterline-lead-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="mt-1 block w-full rounded-lg border border-slate-600 bg-slate-950/70 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-400"
            />
          </div>

          <div>
            <label
              htmlFor="meterline-lead-company"
              className="block text-xs font-medium text-slate-200"
            >
              Company{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="meterline-lead-company"
              type="text"
              maxLength={100}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Acme AI"
              className="mt-1 block w-full rounded-lg border border-slate-600 bg-slate-950/70 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-400"
            />
          </div>

          <label className="flex items-start gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={marketingConsent}
              onChange={(e) => setMarketingConsent(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-500 accent-teal-500"
            />
            <span>
              I agree that Meterline may contact me about this LLM cost review.
            </span>
          </label>

          <button
            type="submit"
            disabled={status === "submitting"}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status === "submitting" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Submitting…
              </>
            ) : (
              <>
                <Mail className="h-4 w-4" aria-hidden="true" />
                Request Meterline review
              </>
            )}
          </button>

          {feedback && (
            <p
              role={status === "error" ? "alert" : "status"}
              className={`flex items-start gap-1.5 text-xs ${
                status === "success" ? "text-teal-300" : "text-amber-300"
              }`}
            >
              {status === "success" ? (
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span>{feedback}</span>
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
