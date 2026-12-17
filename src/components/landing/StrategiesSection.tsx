import {
  ArrowDownUp,
  Clock3,
  DatabaseZap,
  Gauge,
  GitBranch,
} from "lucide-react";

const STRATEGIES = [
  {
    icon: ArrowDownUp,
    title: "Task-Matched Model Selection",
    tag: "Biggest impact",
    description:
      "Downgrade classification, extraction, and routine summarisation from Frontier to Capable or Economy tiers while keeping Frontier reserved for complex multi-step code or reasoning.",
  },
  {
    icon: DatabaseZap,
    title: "Prompt & Context Caching",
    tag: "Up to 90%–95% off cached reads",
    description:
      "Reuse repeated system instructions and knowledge bases. Models differ sharply: Anthropic starts caching at 512 tokens, OpenAI at 1,024, and Gemini 4 implicit caching at 4,096.",
  },
  {
    icon: Clock3,
    title: "Batch & Off-Peak Processing",
    tag: "Up to 50% off",
    description:
      "Shift non-urgent evaluations and digests to 24h Batch APIs (50% off on OpenAI, Anthropic, Gemini, Mistral, Groq) or DeepSeek's 50%-off UTC off-peak windows—respecting non-stacking rules.",
  },
  {
    icon: GitBranch,
    title: "Multi-Tier Request Routing",
    tag: "Quality-safe scaling",
    description:
      "Send easy or low-risk traffic to an Economy model and escalate only ambiguous or long-horizon steps to a Frontier planner.",
  },
  {
    icon: Gauge,
    title: "Committed Capacity & Throughput",
    tag: "High-volume planning",
    description:
      "Identify when steady, predictable monthly token volume justifies provisioned throughput or enterprise rate-card commitments instead of pure on-demand billing.",
  },
] as const;

export function StrategiesSection() {
  return (
    <section
      id="strategies"
      aria-labelledby="strategies-heading"
      className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
    >
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Five optimization levers
        </p>
        <h2
          id="strategies-heading"
          className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
        >
          Every strategy modeled with real provider constraints
        </h2>
        <p className="mt-3 text-base text-slate-600">
          Instead of applying a flat percentage discount across every vendor,
          TokenWise accounts for each provider&apos;s actual eligibility floors,
          write surcharges, and discount stacking rules.
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {STRATEGIES.map((strategy) => {
          const Icon = strategy.icon;
          return (
            <article
              key={strategy.title}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-2xs"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-800">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    {strategy.tag}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {strategy.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {strategy.description}
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
