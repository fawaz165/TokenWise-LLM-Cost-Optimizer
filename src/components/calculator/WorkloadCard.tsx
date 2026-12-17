"use client";

import type {
  Control,
  FieldErrors,
  UseFormRegister,
  UseFormSetValue,
} from "react-hook-form";
import { useWatch } from "react-hook-form";
import { Trash2 } from "lucide-react";
import { PRICING_PROVIDERS } from "@/data/pricing-catalog";
import { getModelById, getModelsByProvider } from "@/lib/pricing/catalog";
import {
  MAX_REQUESTS_PER_MONTH,
  MAX_TOKENS_PER_REQUEST,
  MAX_WORKLOAD_NAME_LENGTH,
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "@/lib/validation/workload";
import type { CalculatorFormValues } from "@/types/workload";

interface WorkloadCardProps {
  index: number;
  totalCount: number;
  control: Control<CalculatorFormValues>;
  register: UseFormRegister<CalculatorFormValues>;
  setValue: UseFormSetValue<CalculatorFormValues>;
  errors: FieldErrors<CalculatorFormValues>["workloads"];
  onRemove: (index: number) => void;
}

export function WorkloadCard({
  index,
  totalCount,
  control,
  register,
  setValue,
  errors,
  onRemove,
}: WorkloadCardProps) {
  const providerId = useWatch({
    control,
    name: `workloads.${index}.providerId`,
  });
  const modelId = useWatch({
    control,
    name: `workloads.${index}.modelId`,
  });
  const workloadId = useWatch({
    control,
    name: `workloads.${index}.id`,
  });

  const availableModels = getModelsByProvider(providerId ?? "openai");
  const selectedModel = getModelById(providerId ?? "", modelId ?? "");
  const rowErrors = errors?.[index];

  const baseId = `workload-${index}`;
  const inputClass = (hasError: boolean) =>
    `mt-1.5 block w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
      hasError
        ? "border-rose-500 focus-visible:outline-rose-600"
        : "border-slate-300 hover:border-slate-400"
    }`;

  return (
    <fieldset className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
      <legend className="sr-only">Workload {index + 1}</legend>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <h2 className="text-base font-semibold text-slate-900">
            Workload {index + 1}
          </h2>
          <span className="wrap-anywhere rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-600">
            {workloadId}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onRemove(index)}
          disabled={totalCount <= 1}
          aria-label={`Remove workload ${index + 1}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Remove
        </button>
      </div>

      <input type="hidden" {...register(`workloads.${index}.id`)} />

      {rowErrors?.id && (
        <p role="alert" className="mt-3 text-sm text-rose-700">{rowErrors.id.message}</p>
      )}
      <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor={`${baseId}-name`}
            className="block text-sm font-medium text-slate-800"
          >
            Workload name{" "}
            <span className="text-xs font-normal text-slate-500">
              (optional)
            </span>
          </label>
          <input
            id={`${baseId}-name`}
            type="text"
            maxLength={MAX_WORKLOAD_NAME_LENGTH}
            placeholder="e.g. Support ticket classifier"
            aria-invalid={Boolean(rowErrors?.name)}
            aria-describedby={
              rowErrors?.name ? `${baseId}-name-error` : undefined
            }
            className={inputClass(Boolean(rowErrors?.name))}
            {...register(`workloads.${index}.name`)}
          />
          {rowErrors?.name && (
            <p
              id={`${baseId}-name-error`}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {rowErrors.name.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-provider`}
            className="block text-sm font-medium text-slate-800"
          >
            Current provider <span className="text-rose-700">*</span>
          </label>
          <select
            id={`${baseId}-provider`}
            aria-required="true"
            aria-invalid={Boolean(rowErrors?.providerId)}
            aria-describedby={
              rowErrors?.providerId ? `${baseId}-provider-error` : undefined
            }
            className={inputClass(Boolean(rowErrors?.providerId))}
            {...register(`workloads.${index}.providerId`, {
              onChange: (event) => {
                const nextProvider = String(event.target.value);
                const nextModels = getModelsByProvider(nextProvider);
                const nextModelId = nextModels[0]?.modelId ?? "";
                setValue(`workloads.${index}.modelId`, nextModelId, {
                  shouldValidate: true,
                  shouldDirty: true,
                });
              },
            })}
          >
            {PRICING_PROVIDERS.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.displayName}
              </option>
            ))}
          </select>
          {rowErrors?.providerId && (
            <p
              id={`${baseId}-provider-error`}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {rowErrors.providerId.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-model`}
            className="block text-sm font-medium text-slate-800"
          >
            Current model <span className="text-rose-700">*</span>
          </label>
          <select
            id={`${baseId}-model`}
            aria-required="true"
            aria-invalid={Boolean(rowErrors?.modelId)}
            aria-describedby={`${baseId}-model-help${
              rowErrors?.modelId ? ` ${baseId}-model-error` : ""
            }`}
            className={inputClass(Boolean(rowErrors?.modelId))}
            {...register(`workloads.${index}.modelId`)}
          >
            {availableModels.map((model) => (
              <option key={model.modelId} value={model.modelId}>
                {model.displayName} ({model.modelId})
              </option>
            ))}
          </select>
          <p id={`${baseId}-model-help`} className="mt-1 text-xs text-slate-500">
            {selectedModel
              ? `Context window: ${selectedModel.contextWindowTokens.toLocaleString(
                  "en-US",
                )} tokens • Caching: ${selectedModel.cacheSupport} • Batch: ${
                  selectedModel.batchSupport
                }`
              : "Filtered by the selected provider."}
          </p>
          {rowErrors?.modelId && (
            <p
              id={`${baseId}-model-error`}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {rowErrors.modelId.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-requests`}
            className="block text-sm font-medium text-slate-800"
          >
            Requests per month <span className="text-rose-700">*</span>
          </label>
          <input
            id={`${baseId}-requests`}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_REQUESTS_PER_MONTH}
            step={1}
            aria-required="true"
            aria-invalid={Boolean(rowErrors?.requestsPerMonth)}
            aria-describedby={`${baseId}-requests-help${
              rowErrors?.requestsPerMonth ? ` ${baseId}-requests-error` : ""
            }`}
            className={inputClass(Boolean(rowErrors?.requestsPerMonth))}
            {...register(`workloads.${index}.requestsPerMonth`, {
              valueAsNumber: true,
            })}
          />
          <p
            id={`${baseId}-requests-help`}
            className="mt-1 text-xs text-slate-500"
          >
            Positive whole number of API calls per month.
          </p>
          {rowErrors?.requestsPerMonth && (
            <p
              id={`${baseId}-requests-error`}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {rowErrors.requestsPerMonth.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${baseId}-input-tokens`}
              className="block text-sm font-medium text-slate-800"
            >
              Avg input tokens <span className="text-rose-700">*</span>
            </label>
            <input
              id={`${baseId}-input-tokens`}
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_TOKENS_PER_REQUEST}
              step={1}
              aria-required="true"
              aria-invalid={Boolean(rowErrors?.avgInputTokens)}
              aria-describedby={
                rowErrors?.avgInputTokens
                  ? `${baseId}-input-tokens-error`
                  : undefined
              }
              className={inputClass(Boolean(rowErrors?.avgInputTokens))}
              {...register(`workloads.${index}.avgInputTokens`, {
                valueAsNumber: true,
              })}
            />
            {rowErrors?.avgInputTokens && (
              <p
                id={`${baseId}-input-tokens-error`}
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-700"
              >
                {rowErrors.avgInputTokens.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${baseId}-output-tokens`}
              className="block text-sm font-medium text-slate-800"
            >
              Avg output tokens <span className="text-rose-700">*</span>
            </label>
            <input
              id={`${baseId}-output-tokens`}
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_TOKENS_PER_REQUEST}
              step={1}
              aria-required="true"
              aria-invalid={Boolean(rowErrors?.avgOutputTokens)}
              aria-describedby={
                rowErrors?.avgOutputTokens
                  ? `${baseId}-output-tokens-error`
                  : undefined
              }
              className={inputClass(Boolean(rowErrors?.avgOutputTokens))}
              {...register(`workloads.${index}.avgOutputTokens`, {
                valueAsNumber: true,
              })}
            />
            {rowErrors?.avgOutputTokens && (
              <p
                id={`${baseId}-output-tokens-error`}
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-700"
              >
                {rowErrors.avgOutputTokens.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor={`${baseId}-task-type`}
            className="block text-sm font-medium text-slate-800"
          >
            Task type <span className="text-rose-700">*</span>
          </label>
          <select
            id={`${baseId}-task-type`}
            aria-required="true"
            aria-invalid={Boolean(rowErrors?.taskType)}
            aria-describedby={`${baseId}-task-help${
              rowErrors?.taskType ? ` ${baseId}-task-error` : ""
            }`}
            className={inputClass(Boolean(rowErrors?.taskType))}
            {...register(`workloads.${index}.taskType`)}
          >
            {TASK_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p id={`${baseId}-task-help`} className="mt-1 text-xs text-slate-500">
            Choose the task that best describes this workload.
          </p>
          {rowErrors?.taskType && (
            <p
              id={`${baseId}-task-error`}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {rowErrors.taskType.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-quality`}
            className="block text-sm font-medium text-slate-800"
          >
            Quality requirement <span className="text-rose-700">*</span>
          </label>
          <select
            id={`${baseId}-quality`}
            aria-required="true"
            aria-invalid={Boolean(rowErrors?.qualityRequirement)}
            aria-describedby={`${baseId}-quality-help${
              rowErrors?.qualityRequirement ? ` ${baseId}-quality-error` : ""
            }`}
            className={inputClass(Boolean(rowErrors?.qualityRequirement))}
            {...register(`workloads.${index}.qualityRequirement`)}
          >
            {QUALITY_REQUIREMENT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p
            id={`${baseId}-quality-help`}
            className="mt-1 text-xs text-slate-500"
          >
            Choose the minimum model quality this task needs.
          </p>
          {rowErrors?.qualityRequirement && (
            <p
              id={`${baseId}-quality-error`}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {rowErrors.qualityRequirement.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-prefix`}
            className="block text-sm font-medium text-slate-800"
          >
            Repeated input prefix (%) <span className="text-rose-700">*</span>
          </label>
          <input
            id={`${baseId}-prefix`}
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="any"
            aria-required="true"
            aria-invalid={Boolean(rowErrors?.repeatedPrefixPercent)}
            aria-describedby={`${baseId}-prefix-help${
              rowErrors?.repeatedPrefixPercent ? ` ${baseId}-prefix-error` : ""
            }`}
            className={inputClass(Boolean(rowErrors?.repeatedPrefixPercent))}
            {...register(`workloads.${index}.repeatedPrefixPercent`, {
              valueAsNumber: true,
            })}
          />
          <p id={`${baseId}-prefix-help`} className="mt-1 text-xs text-slate-500">
            0–100%. Share of input tokens identical at the start of each request.
          </p>
          {rowErrors?.repeatedPrefixPercent && (
            <p
              id={`${baseId}-prefix-error`}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {rowErrors.repeatedPrefixPercent.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${baseId}-batch`}
            className="block text-sm font-medium text-slate-800"
          >
            Batch-eligible requests (%) <span className="text-rose-700">*</span>
          </label>
          <input
            id={`${baseId}-batch`}
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="any"
            aria-required="true"
            aria-invalid={Boolean(rowErrors?.batchEligiblePercent)}
            aria-describedby={`${baseId}-batch-help${
              rowErrors?.batchEligiblePercent ? ` ${baseId}-batch-error` : ""
            }`}
            className={inputClass(Boolean(rowErrors?.batchEligiblePercent))}
            {...register(`workloads.${index}.batchEligiblePercent`, {
              valueAsNumber: true,
            })}
          />
          <p id={`${baseId}-batch-help`} className="mt-1 text-xs text-slate-500">
            0–100%. Share of requests that can wait for asynchronous processing.
          </p>
          {rowErrors?.batchEligiblePercent && (
            <p
              id={`${baseId}-batch-error`}
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-700"
            >
              {rowErrors.batchEligiblePercent.message}
            </p>
          )}
        </div>
      </div>
    </fieldset>
  );
}
