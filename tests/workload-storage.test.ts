import { describe, expect, it } from "vitest";
import {
  clearPersistedWorkloads,
  loadPersistedWorkloads,
  savePersistedWorkloads,
  WORKLOAD_STORAGE_KEY,
  WORKLOAD_STORAGE_VERSION,
  type StorageLike,
} from "@/lib/storage/workload-storage";
import { EXAMPLE_WORKLOADS } from "@/lib/utils/workloads";

class MemoryStorage implements StorageLike {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

describe("Versioned LocalStorage workload persistence", () => {
  it("saves and reloads valid workloads cleanly", () => {
    const storage = new MemoryStorage();
    const saveRes = savePersistedWorkloads(EXAMPLE_WORKLOADS, storage);
    expect(saveRes.ok).toBe(true);

    const loadRes = loadPersistedWorkloads(storage);
    expect(loadRes).toEqual({
      status: "ok",
      workloads: EXAMPLE_WORKLOADS,
      updatedAt: expect.any(String),
    });
    expect(JSON.parse(storage.getItem(WORKLOAD_STORAGE_KEY)!)).toMatchObject({
      version: WORKLOAD_STORAGE_VERSION,
      workloads: EXAMPLE_WORKLOADS,
    });
  });

  it("keeps the last valid draft when an invalid edit is saved", () => {
    const storage = new MemoryStorage();
    expect(savePersistedWorkloads(EXAMPLE_WORKLOADS, storage).ok).toBe(true);
    const lastValid = storage.getItem(WORKLOAD_STORAGE_KEY);

    expect(
      savePersistedWorkloads([{ ...EXAMPLE_WORKLOADS[0], avgInputTokens: -1 }], storage).ok,
    ).toBe(false);
    expect(storage.getItem(WORKLOAD_STORAGE_KEY)).toBe(lastValid);
  });

  it("handles missing storage and empty storage safely", () => {
    // In Node test environment, window is undefined so omitting customStorage tests unavailable storage.
    const unavailable = loadPersistedWorkloads();
    expect(unavailable.status).toBe("unavailable");

    const empty = loadPersistedWorkloads(new MemoryStorage());
    expect(empty.status).toBe("empty");
  });

  it("handles corrupted JSON and schema-invalid stored payloads without throwing", () => {
    const storage = new MemoryStorage();
    storage.setItem(WORKLOAD_STORAGE_KEY, "{not-valid-json");
    expect(loadPersistedWorkloads(storage).status).toBe("corrupted");

    storage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify({
        version: WORKLOAD_STORAGE_VERSION,
        workloads: [
          {
            id: "bad-1",
            providerId: "openai",
            modelId: "claude-opus-5-5",
            requestsPerMonth: -10,
          },
        ],
      }),
    );
    expect(loadPersistedWorkloads(storage).status).toBe("corrupted");
  });

  it("detects schema version mismatches and recovers cleanly on clear", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify({
        version: 99,
        workloads: EXAMPLE_WORKLOADS,
      }),
    );

    const loaded = loadPersistedWorkloads(storage);
    expect(loaded.status).toBe("version_mismatch");
    expect(storage.getItem(WORKLOAD_STORAGE_KEY)).toContain('"version":99');

    expect(clearPersistedWorkloads(storage)).toBe(true);
    expect(loadPersistedWorkloads(storage).status).toBe("empty");
  });

  it("handles storage read/write exceptions and strips unexpected private fields", () => {
    const throwingStorage: StorageLike = {
      getItem() {
        throw new Error("SecurityError");
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
      removeItem() {
        throw new Error("SecurityError");
      },
    };

    expect(loadPersistedWorkloads(throwingStorage).status).toBe("unavailable");
    expect(savePersistedWorkloads(EXAMPLE_WORKLOADS, throwingStorage).ok).toBe(
      false,
    );
    expect(clearPersistedWorkloads(throwingStorage)).toBe(false);

    const storage = new MemoryStorage();
    const withExtraFields = [
      {
        ...EXAMPLE_WORKLOADS[0]!,
        userEmail: "secret@example.com",
        rawPrompt: "CONFIDENTIAL_PROMPT",
      },
    ];
    expect(savePersistedWorkloads(withExtraFields, storage).ok).toBe(true);
    const serialized = storage.getItem(WORKLOAD_STORAGE_KEY) ?? "";
    expect(serialized).not.toContain("secret@example.com");
    expect(serialized).not.toContain("CONFIDENTIAL_PROMPT");
  });
});
