import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { IntakeError } from "@/lib/ai/errors";
import {
  DEFAULT_CALCULATOR_ASSUMPTIONS,
  runCalculatorAnalysis,
} from "@/lib/engine/calculator-runner";
import {
  buildPublicReportSnapshot,
  generateShareSlug,
  PublicReportSnapshotSchema,
  SaveReportRequestSchema,
  ShareSlugSchema,
  type PublicReportSnapshot,
  type SavedPublicReport,
} from "@/lib/validation/report";
import { readBoundedJsonBody } from "./body-reader";
import { extractTrustedClientIp, hashClientIdentifier } from "./client-ip";
import { loadSecurityConfig, type IntakeSecurityConfig } from "./config";
import {
  createSupabaseSecurityStore,
  type IntakeSecurityStore,
} from "./security-store";

export const MAX_REPORT_BODY_BYTES = 65_536;

export interface ReportStore {
  saveReport(params: {
    readonly shareSlug: string;
    readonly title: string;
    readonly isPublic: boolean;
    readonly snapshot: PublicReportSnapshot;
  }): Promise<{
    readonly reportId: string;
    readonly shareSlug: string;
    readonly createdAt: string;
  }>;

  getPublicReport(shareSlug: string): Promise<SavedPublicReport | null>;
}

export function createSupabaseReportStore(
  config: Pick<
    IntakeSecurityConfig,
    "supabaseUrl" | "supabaseServiceRoleKey" | "dbTimeoutMs"
  >,
): ReportStore {
  const supabase = createClient(
    config.supabaseUrl,
    config.supabaseServiceRoleKey,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), config.dbTimeoutMs);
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
    async saveReport({ shareSlug, title, isPublic, snapshot }) {
      const { data, error } = await supabase.rpc("save_public_report", {
        p_share_slug: shareSlug,
        p_title: title,
        p_is_public: isPublic,
        p_workload_count: snapshot.workloads.length,
        p_pricing_verified_at: snapshot.pricingVerifiedAt,
        p_snapshot: snapshot,
      });
      if (error || !Array.isArray(data) || data.length === 0) {
        throw new IntakeError(
          "SECURITY_UNAVAILABLE",
          "Report storage is temporarily unavailable.",
          503,
        );
      }
      const row = data[0] as {
        report_id: string;
        share_slug: string;
        created_at: string;
      };
      return {
        reportId: String(row.report_id),
        shareSlug: String(row.share_slug),
        createdAt: String(row.created_at),
      };
    },

    async getPublicReport(shareSlug) {
      const { data, error } = await supabase.rpc("get_public_report_by_slug", {
        p_share_slug: shareSlug,
      });
      if (error) {
        throw new IntakeError(
          "SECURITY_UNAVAILABLE",
          "Report retrieval is temporarily unavailable.",
          503,
        );
      }
      if (!Array.isArray(data) || data.length === 0) {
        return null;
      }
      const row = data[0] as {
        share_slug: string;
        title: string;
        workload_count: number;
        pricing_verified_at: string | null;
        snapshot: unknown;
        created_at: string;
      };
      const parsedSnapshot = PublicReportSnapshotSchema.safeParse(row.snapshot);
      if (!parsedSnapshot.success) {
        return null;
      }
      return {
        shareSlug: String(row.share_slug),
        title: String(row.title),
        workloadCount: Number(row.workload_count),
        pricingVerifiedAt: row.pricing_verified_at
          ? String(row.pricing_verified_at)
          : null,
        snapshot: parsedSnapshot.data,
        createdAt: String(row.created_at),
      };
    },
  };
}

/**
 * In-memory test double ONLY for isolated automated unit tests.
 */
export function createInMemoryReportStoreForTests(): ReportStore {
  const map = new Map<
    string,
    SavedPublicReport & { readonly isPublic: boolean }
  >();
  return {
    async saveReport({ shareSlug, title, isPublic, snapshot }) {
      const createdAt = new Date().toISOString();
      map.set(shareSlug, {
        shareSlug,
        title,
        isPublic,
        workloadCount: snapshot.workloads.length,
        pricingVerifiedAt: snapshot.pricingVerifiedAt,
        snapshot,
        createdAt,
      });
      return { reportId: `test-${shareSlug}`, shareSlug, createdAt };
    },
    async getPublicReport(shareSlug) {
      const found = map.get(shareSlug);
      if (!found || !found.isPublic) return null;
      return {
        shareSlug: found.shareSlug,
        title: found.title,
        workloadCount: found.workloadCount,
        pricingVerifiedAt: found.pricingVerifiedAt,
        snapshot: found.snapshot,
        createdAt: found.createdAt,
      };
    },
  };
}

export interface SaveReportDeps {
  readonly env?: Record<string, string | undefined>;
  readonly securityConfig?: IntakeSecurityConfig;
  readonly rateLimitStore?: Pick<IntakeSecurityStore, "consumeRateLimit">;
  readonly reportStore?: ReportStore;
}

export async function handleSaveReportRequest(
  request: Request,
  deps: SaveReportDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;

  let rawBody: unknown;
  try {
    rawBody = await readBoundedJsonBody(request, MAX_REPORT_BODY_BYTES);
  } catch (err) {
    if (err instanceof IntakeError) {
      return NextResponse.json(
        { ok: false, error: { code: err.code, message: err.message } },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_INPUT", message: "Invalid request body." } },
      { status: 400 },
    );
  }

  const parsed = SaveReportRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message:
            parsed.error.issues[0]?.message ?? "Report payload is invalid.",
        },
      },
      { status: 400 },
    );
  }

  // Recompute financial snapshot deterministically on the server so clients can
  // never manipulate saved savings totals or bypass catalog limits.
  const analysis = runCalculatorAnalysis(
    parsed.data.workloads,
    parsed.data.assumptions ?? DEFAULT_CALCULATOR_ASSUMPTIONS,
  );
  if (!analysis.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message:
            analysis.issues[0]?.message ??
            "Workloads violate model or token limits.",
        },
      },
      { status: 400 },
    );
  }
  const serverComputedSnapshot = buildPublicReportSnapshot(
    analysis.data.optimization,
  );

  let securityConfig: IntakeSecurityConfig;
  try {
    securityConfig = deps.securityConfig ?? loadSecurityConfig(env);
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SECURITY_UNAVAILABLE",
          message:
            "Saving reports is temporarily unavailable until database configuration is complete.",
        },
      },
      { status: 503 },
    );
  }

  const identity = extractTrustedClientIp(request.headers, env.VERCEL === "1");
  const clientKey = hashClientIdentifier(identity, securityConfig.ipHashSecret);
  const rateStore =
    deps.rateLimitStore ?? createSupabaseSecurityStore(securityConfig);

  try {
    const rate = await rateStore.consumeRateLimit({
      clientKey,
      limit: securityConfig.rateLimitRequests,
      windowSeconds: securityConfig.rateLimitWindowSeconds,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "RATE_LIMITED",
            message: `Too many requests. Please wait ${rate.retryAfterSeconds} seconds before saving another report.`,
          },
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        },
      );
    }
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SECURITY_UNAVAILABLE",
          message: "Rate limiting is temporarily unavailable.",
        },
      },
      { status: 503 },
    );
  }

  const store = deps.reportStore ?? createSupabaseReportStore(securityConfig);
  const shareSlug = generateShareSlug();

  try {
    const saved = await store.saveReport({
      shareSlug,
      title: parsed.data.title,
      isPublic: parsed.data.isPublic,
      snapshot: serverComputedSnapshot,
    });
    return NextResponse.json(
      {
        ok: true,
        shareSlug: saved.shareSlug,
        sharePath: parsed.data.isPublic ? `/r/${saved.shareSlug}` : null,
        createdAt: saved.createdAt,
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SECURITY_UNAVAILABLE",
          message:
            "Could not save the report right now. Please ensure the reports migration has been applied.",
        },
      },
      { status: 503 },
    );
  }
}

export async function handleGetPublicReportRequest(
  slug: string,
  deps: SaveReportDeps = {},
): Promise<Response> {
  const parsedSlug = ShareSlugSchema.safeParse(slug);
  if (!parsedSlug.success) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_INPUT", message: "Invalid report ID." } },
      { status: 400 },
    );
  }

  const env = deps.env ?? process.env;
  let securityConfig: IntakeSecurityConfig;
  try {
    securityConfig = deps.securityConfig ?? loadSecurityConfig(env);
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SECURITY_UNAVAILABLE",
          message: "Report lookup is temporarily unavailable.",
        },
      },
      { status: 503 },
    );
  }

  const store = deps.reportStore ?? createSupabaseReportStore(securityConfig);
  try {
    const report = await store.getPublicReport(parsedSlug.data);
    if (!report) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Report not found." } },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true, report }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SECURITY_UNAVAILABLE",
          message: "Report retrieval is temporarily unavailable.",
        },
      },
      { status: 503 },
    );
  }
}
