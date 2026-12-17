import { z } from "zod";
import { WorkloadListSchema } from "@/lib/validation/workload";
import type { WorkloadList } from "@/types/workload";

export const WORKLOAD_STORAGE_KEY = "tokenwise.workloads.v1";
export const WORKLOAD_STORAGE_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PersistedEnvelopeHeaderSchema = z.object({
  version: z.number().int(),
  updatedAt: z.string().optional(),
  workloads: z.unknown(),
});

export type LoadWorkloadsResult =
  | {
      status: "ok";
      workloads: WorkloadList;
      updatedAt: string | null;
    }
  | { status: "empty" }
  | { status: "unavailable"; reason: string }
  | { status: "version_mismatch"; foundVersion: number }
  | { status: "corrupted"; reason: string };

export type SaveWorkloadsResult =
  | { ok: true; updatedAt: string }
  | { ok: false; reason: string };

function resolveStorage(customStorage?: StorageLike): StorageLike | null {
  if (customStorage) {
    return customStorage;
  }
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadPersistedWorkloads(
  customStorage?: StorageLike,
): LoadWorkloadsResult {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return {
      status: "unavailable",
      reason: "Browser LocalStorage is not available in this environment.",
    };
  }

  let raw: string | null;
  try {
    raw = storage.getItem(WORKLOAD_STORAGE_KEY);
  } catch {
    return {
      status: "unavailable",
      reason: "Browser blocked read access to LocalStorage.",
    };
  }

  if (raw === null || raw.trim() === "") {
    return { status: "empty" };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return {
      status: "corrupted",
      reason: "Saved workload data was not valid JSON.",
    };
  }

  const headerResult = PersistedEnvelopeHeaderSchema.safeParse(parsedJson);
  if (!headerResult.success) {
    return {
      status: "corrupted",
      reason: "Saved workload envelope was missing required structure.",
    };
  }

  if (headerResult.data.version !== WORKLOAD_STORAGE_VERSION) {
    return {
      status: "version_mismatch",
      foundVersion: headerResult.data.version,
    };
  }

  const workloadsResult = WorkloadListSchema.safeParse(
    headerResult.data.workloads,
  );
  if (!workloadsResult.success) {
    return {
      status: "corrupted",
      reason: "Saved workloads failed schema validation.",
    };
  }

  return {
    status: "ok",
    workloads: workloadsResult.data,
    updatedAt: headerResult.data.updatedAt ?? null,
  };
}

export function savePersistedWorkloads(
  workloads: unknown,
  customStorage?: StorageLike,
): SaveWorkloadsResult {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return {
      ok: false,
      reason: "Browser LocalStorage is not available in this environment.",
    };
  }

  // Re-validate through Zod before serializing so invalid states or unexpected
  // extra keys (e.g., emails or raw prompts) are never written to LocalStorage.
  const validated = WorkloadListSchema.safeParse(workloads);
  if (!validated.success) {
    return {
      ok: false,
      reason: "Cannot persist invalid workload data.",
    };
  }

  const updatedAt = new Date().toISOString();
  const payload = {
    version: WORKLOAD_STORAGE_VERSION,
    updatedAt,
    workloads: validated.data,
  };

  try {
    storage.setItem(WORKLOAD_STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, updatedAt };
  } catch {
    return {
      ok: false,
      reason: "Browser LocalStorage quota exceeded or write access blocked.",
    };
  }
}

export function clearPersistedWorkloads(customStorage?: StorageLike): boolean {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return false;
  }
  try {
    storage.removeItem(WORKLOAD_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
