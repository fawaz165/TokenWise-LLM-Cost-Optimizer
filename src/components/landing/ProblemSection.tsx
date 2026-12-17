import { AlertTriangle, Clock, Cpu, Repeat } from "lucide-react";

const PROBLEMS = [
  {
    icon: Cpu,
    title: "Paying Frontier rates for routine tasks",
    description:
      "Teams prototype with flagship models and leave them wired into classification, extraction, and short summarisation—paying 10x to 80x more than capable Economy models require.",
  },
  {
    icon: Repeat,
    title: "Re-billing identical system prompts every call",
    description:
      "Sending the same 2,000-token instructions or RAG corpus uncached on every request wastes up to 90%–95% of input spend—yet each provider enforces different prefix minimums and write fees.",
  },
  {
    icon: Clock,
    title: "Running async pipelines at synchronous rates",
    description:
      "Overnight evaluations, document digests, and bulk tagging rarely need sub-second latency, yet teams default to synchronous endpoints instead of 50%-off Batch APIs or off-peak UTC windows.",
  },
  {
    icon: AlertTriangle,
    title: "Stepping into hidden context-length cliffs",
    description:
      "Crossing 100K tokens on Haiku 5.5 multiplies rates by 5x, and crossing 272K tokens on OpenAI doubles the entire request's input cost—not just the extra tokens.",
  },
] as const;

export function ProblemSection() {
  return (
    <section
      aria-labelledby="problem-heading"
      className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
    >
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Why LLM bills quietly balloon
        </p>
        <h2
          id="problem-heading"
          className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
        >
          Most API overspend comes from default settings, not traffic growth
        </h2>
        <p className="mt-3 text-base text-slate-600">
          Engineering teams rarely lack cheaper options—they lack a transparent
          way to compare task quality requirements against complex provider rate
          cards.
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        {PROBLEMS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-800">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {item.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
