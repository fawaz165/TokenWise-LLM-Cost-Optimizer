import { createUniqueWorkloadId } from "@/lib/utils/workloads";
import { MAX_WORKLOADS } from "@/lib/validation/workload";
import type { Workload } from "@/types/workload";

export interface MergeExtractedResult {
  readonly ok: true;
  readonly workloads: readonly Workload[];
  readonly shouldInvalidateResults: boolean;
  readonly showStaleNotice: boolean;
}

export interface MergeExtractedError {
  readonly ok: false;
  readonly reason: string;
}

/**
 * Pure, deterministic state transition for applying confirmed AI-extracted
 * workloads into the calculator (`append` or `replace`).
 * Guarantees unique workload IDs, enforces `MAX_WORKLOADS`, and marks any
 * prior optimization results as stale.
 */
export function mergeExtractedWorkloads(params: {
  readonly existing: readonly Workload[];
  readonly incoming: readonly Workload[];
  readonly mode: "append" | "replace";
  readonly hasExistingResults: boolean;
}): MergeExtractedResult | MergeExtractedError {
  const { existing, incoming, mode, hasExistingResults } = params;

  if (incoming.length === 0) {
    return { ok: false, reason: "No draft workloads were provided." };
  }

  if (mode === "append" && existing.length + incoming.length > MAX_WORKLOADS) {
    return {
      ok: false,
      reason: `Appending ${incoming.length} workload(s) to ${existing.length} existing workload(s) exceeds the maximum of ${MAX_WORKLOADS}.`,
    };
  }

  if (mode === "replace" && incoming.length > MAX_WORKLOADS) {
    return {
      ok: false,
      reason: `Cannot replace with more than ${MAX_WORKLOADS} workloads.`,
    };
  }

  let combined: Workload[];
  if (mode === "append") {
    const takenIds = existing.map((w) => w.id);
    const uniqueIncoming = incoming.map((w) => {
      const nextId = takenIds.includes(w.id)
        ? createUniqueWorkloadId(takenIds)
        : w.id;
      takenIds.push(nextId);
      return { ...w, id: nextId };
    });
    combined = [...existing, ...uniqueIncoming];
  } else {
    const takenIds: string[] = [];
    combined = incoming.map((w) => {
      const nextId = takenIds.includes(w.id)
        ? createUniqueWorkloadId(takenIds)
        : w.id;
      takenIds.push(nextId);
      return { ...w, id: nextId };
    });
  }

  return {
    ok: true,
    workloads: combined,
    shouldInvalidateResults: hasExistingResults,
    showStaleNotice: hasExistingResults,
  };
}

/**
 * Coordinates overlapping or cancelled intake requests so stale responses
 * from superseded requests can never overwrite newer UI state.
 */
export function createIntakeRequestTracker() {
  let latestId = 0;
  let activeController: AbortController | null = null;

  return {
    begin(): { readonly id: number; readonly signal: AbortSignal } {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      latestId += 1;
      return { id: latestId, signal: controller.signal };
    },
    isCurrent(id: number): boolean {
      return id === latestId;
    },
    cancel(): void {
      activeController?.abort();
      activeController = null;
      latestId += 1;
    },
    finish(id: number): void {
      if (id === latestId) {
        activeController = null;
      }
    },
  };
}
