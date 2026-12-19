import { createClient } from "@supabase/supabase-js";
import { IntakeError } from "@/lib/ai/errors";
import { HARD_DAILY_BUDGET_CAP_PICO_USD } from "./billing-bounds";
import type { IntakeSecurityConfig } from "./config";

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly currentCount: number;
  readonly retryAfterSeconds: number;
  readonly resetAt: string;
}

export interface BudgetReserveResult {
  readonly granted: boolean;
  readonly reason:
    | "reserved"
    | "budget_exceeded"
    | "budget_halted"
    | "duplicate_request";
  readonly reservedTotalPicoUsd: bigint;
  readonly settledTotalPicoUsd: bigint;
}

export type BudgetSettlementOutcome = "settled" | "retained";

export interface BudgetSettleResult {
  readonly applied: boolean;
  readonly status: "settled" | "retained" | "overrun_halted";
  readonly budgetDate: string;
  readonly settledTotalPicoUsd: bigint;
  readonly reservedTotalPicoUsd: bigint;
}

export interface IntakeSecurityStore {
  consumeRateLimit(params: {
    readonly clientKey: string;
    readonly limit: number;
    readonly windowSeconds: number;
  }): Promise<RateLimitResult>;

  reserveDailyBudget(params: {
    readonly requestId: string;
    readonly budgetDate: string;
    readonly reservePicoUsd: bigint;
    readonly capPicoUsd: bigint;
    readonly modelId: string;
  }): Promise<BudgetReserveResult>;

  settleDailyBudget(params: {
    readonly requestId: string;
    readonly actualPicoUsd: bigint | null;
    readonly outcome: BudgetSettlementOutcome;
  }): Promise<BudgetSettleResult>;
}

/**
 * Production Supabase PostgreSQL security store calling atomic SECURITY DEFINER
 * RPC functions (`consume_intake_rate_limit`, `reserve_llm_daily_budget`,
 * `settle_llm_daily_budget`). Fails closed on errors or timeouts — NEVER falls
 * back to an in-memory store in production.
 */
export function createSupabaseSecurityStore(
  config: Pick<
    IntakeSecurityConfig,
    "supabaseUrl" | "supabaseServiceRoleKey" | "dbTimeoutMs"
  >,
): IntakeSecurityStore {
  const supabase = createClient(
    config.supabaseUrl,
    config.supabaseServiceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: (input, init) => {
          const controller = new AbortController();
          const timer = setTimeout(
            () => controller.abort(),
            config.dbTimeoutMs,
          );
          const mergedSignal = init?.signal
            ? AbortSignal.any([init.signal, controller.signal])
            : controller.signal;
          return fetch(input, { ...init, signal: mergedSignal }).finally(() =>
            clearTimeout(timer),
          );
        },
      },
    },
  );

  return {
    async consumeRateLimit({ clientKey, limit, windowSeconds }) {
      const { data, error } = await supabase.rpc("consume_intake_rate_limit", {
        p_client_key: clientKey,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      });
      if (error || !Array.isArray(data) || data.length !== 1) {
        throw new IntakeError(
          "SECURITY_UNAVAILABLE",
          "Rate limit security store is temporarily unavailable.",
          503,
        );
      }
      const row = data[0] as {
        allowed: boolean;
        current_count: number;
        retry_after_seconds: number;
        reset_at: string;
      };
      return {
        allowed: row.allowed === true,
        currentCount: Number(row.current_count),
        retryAfterSeconds: Number(row.retry_after_seconds),
        resetAt: String(row.reset_at),
      };
    },

    async reserveDailyBudget({
      requestId,
      budgetDate,
      reservePicoUsd,
      capPicoUsd,
      modelId,
    }) {
      const { data, error } = await supabase.rpc("reserve_llm_daily_budget", {
        p_request_id: requestId,
        p_budget_date: budgetDate,
        p_reserve_pico_usd: reservePicoUsd.toString(),
        p_cap_pico_usd: capPicoUsd.toString(),
        p_model_id: modelId,
      });
      if (error || !Array.isArray(data) || data.length !== 1) {
        throw new IntakeError(
          "SECURITY_UNAVAILABLE",
          "Daily budget security store is temporarily unavailable.",
          503,
        );
      }
      const row = data[0] as {
        granted: boolean;
        reason: BudgetReserveResult["reason"];
        reserved_total_pico_usd: string | number;
        settled_total_pico_usd: string | number;
      };
      return {
        granted: row.granted === true && row.reason === "reserved",
        reason: row.reason,
        reservedTotalPicoUsd: BigInt(row.reserved_total_pico_usd),
        settledTotalPicoUsd: BigInt(row.settled_total_pico_usd),
      };
    },

    async settleDailyBudget({ requestId, actualPicoUsd, outcome }) {
      const { data, error } = await supabase.rpc("settle_llm_daily_budget", {
        p_request_id: requestId,
        p_actual_pico_usd:
          actualPicoUsd !== null ? actualPicoUsd.toString() : null,
        p_outcome: outcome,
      });
      if (error || !Array.isArray(data) || data.length !== 1) {
        throw new IntakeError(
          "SECURITY_UNAVAILABLE",
          "Daily budget settlement store is temporarily unavailable.",
          503,
        );
      }
      const row = data[0] as {
        applied: boolean;
        status: BudgetSettleResult["status"];
        budget_date: string;
        settled_total_pico_usd: string | number;
        reserved_total_pico_usd: string | number;
      };
      return {
        applied: row.applied === true,
        status: row.status,
        budgetDate: String(row.budget_date),
        settledTotalPicoUsd: BigInt(row.settled_total_pico_usd),
        reservedTotalPicoUsd: BigInt(row.reserved_total_pico_usd),
      };
    },
  };
}

/**
 * In-memory test double ONLY for isolated automated unit tests.
 * NEVER used as a fallback in production. Does NOT prove PostgreSQL
 * multi-instance transactional concurrency.
 */
export function createInMemorySecurityStoreForTests(options?: {
  nowFn?: () => number;
}): IntakeSecurityStore {
  const nowFn = options?.nowFn ?? (() => Date.now());
  const rateBuckets = new Map<string, { count: number; expiresAtMs: number }>();
  const budgets = new Map<
    string,
    { reserved: bigint; settled: bigint; halted: boolean }
  >();
  let globalHalted = false;
  const events = new Map<
    string,
    {
      budgetDate: string;
      reservedPicoUsd: bigint;
      actualPicoUsd: bigint | null;
      status: "reserved" | "settled" | "retained" | "overrun_halted";
    }
  >();

  return {
    async consumeRateLimit({ clientKey, limit, windowSeconds }) {
      const nowMs = nowFn();
      const windowMs = windowSeconds * 1_000;
      const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
      const expiresAtMs = windowStartMs + windowMs;
      const key = `${clientKey}:${windowStartMs}`;

      const existing = rateBuckets.get(key);
      const nextCount = (existing?.count ?? 0) + 1;
      rateBuckets.set(key, { count: nextCount, expiresAtMs });

      const allowed = nextCount <= limit;
      return {
        allowed,
        currentCount: nextCount,
        retryAfterSeconds: allowed
          ? 0
          : Math.max(1, Math.ceil((expiresAtMs - nowMs) / 1_000)),
        resetAt: new Date(expiresAtMs).toISOString(),
      };
    },

    async reserveDailyBudget({
      requestId,
      budgetDate,
      reservePicoUsd,
      capPicoUsd,
    }) {
      if (capPicoUsd <= 0n || capPicoUsd > HARD_DAILY_BUDGET_CAP_PICO_USD) {
        throw new Error("capPicoUsd exceeds hard $5 ceiling.");
      }
      if (reservePicoUsd < 0n) {
        throw new Error("reservePicoUsd must be non-negative.");
      }

      const day = budgets.get(budgetDate) ?? {
        reserved: 0n,
        settled: 0n,
        halted: false,
      };
      if (events.has(requestId)) {
        return {
          granted: false,
          reason: "duplicate_request",
          reservedTotalPicoUsd: day.reserved,
          settledTotalPicoUsd: day.settled,
        };
      }
      if (globalHalted || day.halted) {
        return {
          granted: false,
          reason: "budget_halted",
          reservedTotalPicoUsd: day.reserved,
          settledTotalPicoUsd: day.settled,
        };
      }
      if (day.settled + day.reserved + reservePicoUsd > capPicoUsd) {
        return {
          granted: false,
          reason: "budget_exceeded",
          reservedTotalPicoUsd: day.reserved,
          settledTotalPicoUsd: day.settled,
        };
      }

      const updated = {
        ...day,
        reserved: day.reserved + reservePicoUsd,
      };
      budgets.set(budgetDate, updated);
      events.set(requestId, {
        budgetDate,
        reservedPicoUsd: reservePicoUsd,
        actualPicoUsd: null,
        status: "reserved",
      });
      return {
        granted: true,
        reason: "reserved",
        reservedTotalPicoUsd: updated.reserved,
        settledTotalPicoUsd: updated.settled,
      };
    },

    async settleDailyBudget({ requestId, actualPicoUsd, outcome }) {
      const ev = events.get(requestId);
      if (!ev) {
        throw new Error(`Unknown requestId: ${requestId}`);
      }
      const day = budgets.get(ev.budgetDate) ?? {
        reserved: 0n,
        settled: 0n,
        halted: false,
      };

      if (ev.status !== "reserved") {
        return {
          applied: false,
          status: ev.status,
          budgetDate: ev.budgetDate,
          settledTotalPicoUsd: day.settled,
          reservedTotalPicoUsd: day.reserved,
        };
      }

      let finalActual: bigint;
      let finalStatus: "settled" | "retained" | "overrun_halted";
      let overrun = false;

      if (outcome === "retained" || actualPicoUsd === null || actualPicoUsd < 0n) {
        finalActual = ev.reservedPicoUsd;
        finalStatus = "retained";
      } else {
        finalActual = actualPicoUsd;
        if (finalActual > ev.reservedPicoUsd) {
          overrun = true;
          finalStatus = "overrun_halted";
        } else {
          finalStatus = "settled";
        }
      }

      const updatedReserved =
        day.reserved >= ev.reservedPicoUsd
          ? day.reserved - ev.reservedPicoUsd
          : 0n;
      const updated = {
        reserved: updatedReserved,
        settled: day.settled + finalActual,
        halted: day.halted || overrun,
      };
      if (overrun) {
        globalHalted = true;
      }
      budgets.set(ev.budgetDate, updated);
      events.set(requestId, {
        ...ev,
        actualPicoUsd: finalActual,
        status: finalStatus,
      });

      return {
        applied: true,
        status: finalStatus,
        budgetDate: ev.budgetDate,
        settledTotalPicoUsd: updated.settled,
        reservedTotalPicoUsd: updated.reserved,
      };
    },
  };
}
