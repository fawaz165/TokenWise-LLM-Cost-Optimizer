import { Eye, HardDrive, Lock, Scale } from "lucide-react";

const PILLARS = [
  {
    icon: Scale,
    title: "Deterministic math only",
    description:
      "When optional natural-language intake is enabled, the LLM only parses structured draft fields for review. All pricing lookups, threshold checks, and savings math run in deterministic TypeScript.",
  },
  {
    icon: Lock,
    title: "Zero API credentials needed",
    description:
      "TokenWise never asks for provider API keys, billing tokens, or production request logs. Estimate your spend safely from aggregate token metrics.",
  },
  {
    icon: HardDrive,
    title: "Browser-local drafts by default",
    description:
      "Manual workloads stay in your own browser's localStorage without account creation or prompt retention. Public report links are strictly opt-in and scrub personal emails.",
  },
  {
    icon: Eye,
    title: "Honest limitations & sources",
    description:
      "Every rate carries its official source URL and verification date (2026-12-18). Unverified or unsupported features are marked explicitly rather than guessed as $0.",
  },
] as const;

export function PrivacySection() {
  return (
    <section
      id="privacy"
      aria-labelledby="privacy-heading"
      className="border-y border-slate-200/80 bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Privacy &amp; transparency
            </p>
            <h2
              id="privacy-heading"
              className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
            >
              Built for engineering trust from line one
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Cost tools lose credibility the moment they invent benchmark wins
              or hide pricing assumptions. TokenWise keeps every assumption
              inspectable and separates research-backed tiers from provisional
              ones.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:col-span-8">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-5"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3.5 text-base font-semibold text-slate-900">
                    {pillar.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
