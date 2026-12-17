import { getModelsByProvider } from "@/lib/pricing/catalog";
import type { ProviderId } from "@/types/pricing";
import type { Workload } from "@/types/workload";

export function createUniqueWorkloadId(existingIds: readonly string[]): string {
  const taken = new Set(existingIds);
  let counter = existingIds.length + 1;
  while (taken.has(`workload-${counter}`)) {
    counter += 1;
  }
  return `workload-${counter}`;
}

export function createDefaultWorkload(existingIds: readonly string[] = []): Workload {
  const defaultProvider: ProviderId = "openai";
  const defaultModel = getModelsByProvider(defaultProvider)[0]?.modelId ?? "gpt-6.3-astra";

  return {
    id: createUniqueWorkloadId(existingIds),
    name: "",
    providerId: defaultProvider,
    modelId: defaultModel,
    requestsPerMonth: 100_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 250,
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedPrefixPercent: 40,
    batchEligiblePercent: 0,
  };
}

/**
 * Clearly labelled demonstration data for the "Load example workload" action.
 * Contains no customer data, emails, credentials, or cost calculations.
 */
export const EXAMPLE_WORKLOADS: readonly Workload[] = [
  {
    id: "example-support-triage",
    name: "Example: Support Ticket Triage",
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 2_000_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 120,
    taskType: "classification_extraction",
    qualityRequirement: "cheapest_that_works",
    repeatedPrefixPercent: 70,
    batchEligiblePercent: 40,
  },
  {
    id: "example-coding-assistant",
    name: "Example: PR Review & Code Assistant",
    providerId: "anthropic",
    modelId: "claude-opus-5-5",
    requestsPerMonth: 250_000,
    avgInputTokens: 6_500,
    avgOutputTokens: 900,
    taskType: "code_generation",
    qualityRequirement: "must_stay_frontier",
    repeatedPrefixPercent: 55,
    batchEligiblePercent: 0,
  },
] as const;

export function formatWholeNumber(value: number): string {
  return value.toLocaleString("en-US");
}
