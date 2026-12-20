import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { IntakeError } from "@/lib/ai/errors";
import { LeadCaptureSchema, type LeadCaptureInput } from "@/lib/validation/lead";
import { readBoundedJsonBody } from "./body-reader";
import { extractTrustedClientIp, hashClientIdentifier } from "./client-ip";
import { loadSecurityConfig, type IntakeSecurityConfig } from "./config";
import {
  createSupabaseSecurityStore,
  type IntakeSecurityStore,
} from "./security-store";

export const MAX_LEAD_BODY_BYTES = 8_192;

export interface LeadCaptureStore {
  recordLead(input: LeadCaptureInput): Promise<{ readonly leadId: string }>;
}

export function createSupabaseLeadStore(
  config: Pick<
    IntakeSecurityConfig,
    "supabaseUrl" | "supabaseServiceRoleKey" | "dbTimeoutMs"
  >,
): LeadCaptureStore {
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
    async recordLead(input) {
      const { data, error } = await supabase.rpc("record_lead_capture", {
        p_email: input.email,
        p_company: input.company ?? null,
        p_monthly_spend_band: input.monthlySpendBand ?? null,
        p_marketing_consent: input.marketingConsent,
        p_workload_count: input.workloadCount,
        p_estimated_monthly_savings_usd: input.estimatedMonthlySavingsUsd,
      });
      if (error || !Array.isArray(data) || data.length === 0) {
        throw new IntakeError(
          "SECURITY_UNAVAILABLE",
          "Lead capture storage is temporarily unavailable.",
          503,
        );
      }
      const row = data[0] as { lead_id: string };
      return { leadId: String(row.lead_id) };
    },
  };
}

export interface HandleLeadCaptureDeps {
  readonly env?: Record<string, string | undefined>;
  readonly securityConfig?: IntakeSecurityConfig;
  readonly rateLimitStore?: Pick<IntakeSecurityStore, "consumeRateLimit">;
  readonly leadStore?: LeadCaptureStore;
}

export async function handleLeadCaptureRequest(
  request: Request,
  deps: HandleLeadCaptureDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;

  let rawBody: unknown;
  try {
    rawBody = await readBoundedJsonBody(request, MAX_LEAD_BODY_BYTES);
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

  const parsed = LeadCaptureSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message: parsed.error.issues[0]?.message ?? "Please check your details.",
        },
      },
      { status: 400 },
    );
  }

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
            "Lead capture is temporarily unavailable until database configuration is complete.",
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
            message: `Too many submissions. Please wait ${rate.retryAfterSeconds} seconds before trying again.`,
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
          message: "Rate limiting is temporarily unavailable. Please try again later.",
        },
      },
      { status: 503 },
    );
  }

  const leadStore = deps.leadStore ?? createSupabaseLeadStore(securityConfig);
  try {
    const saved = await leadStore.recordLead(parsed.data);
    return NextResponse.json(
      {
        ok: true,
        leadId: saved.leadId,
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
            "Could not save your request right now. Please try again shortly.",
        },
      },
      { status: 503 },
    );
  }
}
