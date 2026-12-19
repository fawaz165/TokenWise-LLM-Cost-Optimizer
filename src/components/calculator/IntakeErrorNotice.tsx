"use client";

import { AlertTriangle, ArrowLeft } from "lucide-react";

interface IntakeErrorNoticeProps {
  message: string;
  onManualFallback: () => void;
}

export function IntakeErrorNotice({
  message,
  onManualFallback,
}: IntakeErrorNoticeProps) {
  return (
    <div
      role="alert"
      className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-relaxed">{message}</p>
          <p className="mt-1 text-xs text-amber-900">
            Your description stays in this session so you can copy or retry it
            later.
          </p>
          <button
            type="button"
            onClick={onManualFallback}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Enter workloads manually
          </button>
        </div>
      </div>
    </div>
  );
}
