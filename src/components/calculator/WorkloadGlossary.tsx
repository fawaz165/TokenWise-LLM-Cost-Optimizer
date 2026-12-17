import { BookOpen, Info } from "lucide-react";
import {
  MAX_REQUESTS_PER_MONTH,
  MAX_TOKENS_PER_REQUEST,
  MAX_WORKLOAD_NAME_LENGTH,
  MAX_WORKLOADS,
} from "@/lib/validation/workload";

export function WorkloadGlossary() {
  return (
    <aside
      id="workload-guide"
      aria-labelledby="glossary-heading"
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
    >
      <div className="flex items-center gap-2 text-slate-900">
        <BookOpen className="h-4.5 w-4.5 text-teal-700" aria-hidden="true" />
        <h2 id="glossary-heading" className="text-base font-semibold">
          Plain-language field guide
        </h2>
      </div>

      <dl className="mt-4 space-y-4 text-sm">
        <div>
          <dt className="font-semibold text-slate-900">Tokens</dt>
          <dd className="mt-1 leading-relaxed text-slate-600">
            Roughly 4 characters or ~0.75 English words per token. Input tokens
            cover your system prompt, retrieved documents, and user message;
            output tokens cover the model&apos;s generated reply.
          </dd>
        </div>

        <div>
          <dt className="font-semibold text-slate-900">
            Repeated input prefix (%)
          </dt>
          <dd className="mt-1 leading-relaxed text-slate-600">
            The share of each request&apos;s input that stays identical across
            calls—such as fixed system instructions, tool schemas, or shared
            reference docs. Cache eligibility depends on the provider and model.
          </dd>
        </div>

        <div>
          <dt className="font-semibold text-slate-900">
            Batch-eligible requests (%)
          </dt>
          <dd className="mt-1 leading-relaxed text-slate-600">
            The share of traffic that can wait for asynchronous processing
            instead of requiring an immediate response.
          </dd>
        </div>
      </dl>

      <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
        <p className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
          <Info className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
          Validation limits &amp; privacy
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>1 to {MAX_WORKLOADS} workloads per review.</li>
          <li>
            Monthly requests run from 1 to {MAX_REQUESTS_PER_MONTH.toLocaleString("en-US")}.
          </li>
          <li>
            Input and output each allow 0 to {MAX_TOKENS_PER_REQUEST.toLocaleString("en-US")}{" "}
            tokens per request, with at least one nonzero value.
          </li>
          <li>Percentages allow decimals from 0 to 100.</li>
          <li>Optional names allow up to {MAX_WORKLOAD_NAME_LENGTH} characters.</li>
          <li>Use a short label and keep sensitive text out of the name.</li>
        </ul>
      </div>
    </aside>
  );
}
