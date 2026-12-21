"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "data-stored",
    question: "Is my data stored?",
    answer:
      "Unsaved manual workloads run locally in your browser's localStorage without user accounts, API keys, or prompt storage. Saving or emailing a report link (/r/[slug]) is strictly opt-in, excludes raw prompts, blocks/replaces email-address patterns, and uses noindex metadata—avoid entering personal names or confidential company details in public report titles.",
  },
  {
    id: "accuracy",
    question: "How accurate is this?",
    answer:
      "TokenWise sources base token rates, caching floors, cache write fees, batch discounts, and context-length cliffs directly from official provider rate cards (verified 2026-12-18). All financial calculations are deterministic—never estimated by an LLM. Scenario assumptions such as cache-hit rate and routing split are editable, and task quality tiers remain directional baselines requiring evals before migrating.",
  },
  {
    id: "api-keys",
    question: "Do I need an API key or account to use TokenWise?",
    answer:
      "No. TokenWise is free, works without authentication, and never asks for your OpenAI, Anthropic, Google, Mistral, DeepSeek, or Groq API keys. You only enter workload estimates such as monthly request count and average token sizes.",
  },
  {
    id: "strategies",
    question: "Which optimization levers does the cost engine evaluate?",
    answer:
      "The deterministic cost engine evaluates five strategies without double-counting: task-appropriate model downgrades, prompt/context caching (respecting minimum token floors, TTL write fees, and explicit cache storage), asynchronous batch or DeepSeek off-peak UTC scheduling, multi-tier request routing, and a separate illustrative 20% Meterline committed-capacity benchmark.",
  },
  {
    id: "roadmap",
    question: "What works without sign-in or server AI features?",
    answer:
      "You can use the verified 21-model pricing catalog, deterministic baseline/optimization calculator, Recharts savings charts, and opt-in saved shareable reports (/r/[slug]) on /calculator with zero API keys. Optional AI workload extraction is rate-limited and may be disabled in public environments while manual entry remains fully available.",
  },
];

export function FaqSection() {
  const [openId, setOpenId] = useState<string>(FAQ_ITEMS[0]!.id);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
    >
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Frequently asked questions
        </p>
        <h2
          id="faq-heading"
          className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
        >
          Clear answers on privacy, accuracy, and scope
        </h2>
      </div>

      <div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
        {FAQ_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          const panelId = `faq-panel-${item.id}`;
          const buttonId = `faq-button-${item.id}`;

          return (
            <div key={item.id} className="px-6 py-5">
              <h3>
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenId(isOpen ? "" : item.id)}
                  className="flex w-full items-center justify-between gap-4 rounded-lg text-left text-base font-semibold text-slate-900 transition-colors hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${
                      isOpen ? "rotate-180 text-teal-700" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </h3>
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                hidden={!isOpen}
                className="mt-3 text-sm leading-relaxed text-slate-600"
              >
                {item.answer}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
