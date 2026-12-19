"use client";

import type { KeyboardEvent } from "react";
import { SlidersHorizontal, Sparkles } from "lucide-react";

export type CalculatorInputMode = "manual" | "ai";

interface WorkloadInputModeProps {
  mode: CalculatorInputMode;
  onModeChange: (nextMode: CalculatorInputMode) => void;
}

export function WorkloadInputMode({
  mode,
  onModeChange,
}: WorkloadInputModeProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const next: CalculatorInputMode = mode === "manual" ? "ai" : "manual";
      onModeChange(next);
      document.getElementById(`input-mode-tab-${next}`)?.focus();
    }
  }

  return (
    <div
      role="tablist"
      aria-label="Workload input method"
      className="mb-6 inline-flex w-full rounded-xl border border-slate-200 bg-slate-100 p-1 sm:w-auto"
    >
      <button
        id="input-mode-tab-manual"
        type="button"
        role="tab"
        aria-selected={mode === "manual"}
        aria-controls="input-mode-panel-manual"
        tabIndex={mode === "manual" ? 0 : -1}
        onClick={() => onModeChange("manual")}
        onKeyDown={handleKeyDown}
        className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:flex-none ${
          mode === "manual"
            ? "bg-white text-slate-900 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
        Manual entry
      </button>

      <button
        id="input-mode-tab-ai"
        type="button"
        role="tab"
        aria-selected={mode === "ai"}
        aria-controls="input-mode-panel-ai"
        tabIndex={mode === "ai" ? 0 : -1}
        onClick={() => onModeChange("ai")}
        onKeyDown={handleKeyDown}
        className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:flex-none ${
          mode === "ai"
            ? "bg-white text-slate-900 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        <Sparkles className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
        Describe with AI
      </button>
    </div>
  );
}
