import { Calculator, FileSpreadsheet, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

const STEPS = [
  {
    step: "01",
    icon: FileSpreadsheet,
    status: "Available today",
    title: "Capture your production workloads",
    description:
      "Enter one or more LLM workloads manually with provider, model, monthly request volume, token sizes, repeated prefix share, batch eligibility, and quality tolerance. Natural-language intake joins on Day 3.",
  },
  {
    step: "02",
    icon: Calculator,
    status: "Available today",
    title: "Run deterministic cost & strategy math",
    description:
      "Our deterministic engine evaluates verified provider rate cards—including context cliffs, cache write TTLs, and non-stacking batch policies—to calculate savings without double-counting.",
  },
  {
    step: "03",
    icon: Share2,
    status: "Available today",
    title: "Review, save, and share the plan",
    description:
      "Inspect per-workload trade-offs and export a structured report via email or unique public URL for your engineering team or founders to review before running evals.",
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="border-y border-slate-200/80 bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            How TokenWise works
          </p>
          <h2
            id="how-it-works-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
          >
            From raw token assumptions to an auditable savings plan
          </h2>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {STEPS.map((item) => {
            const Icon = item.icon;
            const isToday = item.status.startsWith("Available");
            return (
              <div
                key={item.step}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <Badge variant={isToday ? "teal" : "neutral"}>
                      {item.status}
                    </Badge>
                  </div>

                  <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Step {item.step}
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
