import { NextResponse } from "next/server";
import { IntakeError } from "@/lib/ai/errors";
import { readBoundedJsonBody } from "@/lib/security/body-reader";
import { extractTrustedClientIp, hashClientIdentifier } from "@/lib/security/client-ip";
import { loadSecurityConfig, type IntakeSecurityConfig } from "@/lib/security/config";
import {
  createSupabaseReportStore,
  type ReportStore,
} from "@/lib/security/report-store";
import {
  createSupabaseSecurityStore,
  type IntakeSecurityStore,
} from "@/lib/security/security-store";
import {
  SendReportEmailRequestSchema,
  type SavedPublicReport,
} from "@/lib/validation/report";

export const MAX_EMAIL_BODY_BYTES = 8_192;

export interface ResendSendResult {
  readonly ok: true;
  readonly messageId: string;
}

export interface ResendFailureResult {
  readonly ok: false;
  readonly status: number;
  readonly message: string;
}

export type ResendEmailSender = (params: {
  readonly toEmail: string;
  readonly report: SavedPublicReport;
  readonly shareUrl: string;
}) => Promise<ResendSendResult | ResendFailureResult>;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatUsd(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Server-only Resend REST client. Reports success ONLY when Resend returns
 * HTTP 2xx AND a non-empty message `id`. Never logs or exposes API keys.
 */
export function createResendEmailSender(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): ResendEmailSender | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const fromEmail = env.EMAIL_FROM?.trim();
  if (!apiKey || !fromEmail) {
    return null;
  }

  return async ({ toEmail, report, shareUrl }) => {
    const { snapshot } = report;
    const safeTitle = escapeHtml(report.title);
    const safeUrl = escapeHtml(shareUrl);
    const safeDisclaimer = escapeHtml(snapshot.disclaimer);

    const html = [
      `<div style="font-family:Inter,system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">`,
      `<h2 style="margin-bottom:8px;">${safeTitle}</h2>`,
      `<p style="color:#475569;font-size:14px;margin-top:0;">TokenWise — LLM Cost Optimization Report (Meterline)</p>`,
      `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">`,
      `<tr><td style="padding:6px 0;color:#64748b;">Current monthly cost</td><td style="text-align:right;font-weight:600;">${formatUsd(snapshot.baselineMonthlyCostUsd)}</td></tr>`,
      `<tr><td style="padding:6px 0;color:#64748b;">Optimized monthly cost</td><td style="text-align:right;font-weight:600;">${formatUsd(snapshot.optimizedMonthlyCostUsd)}</td></tr>`,
      `<tr><td style="padding:6px 0;color:#0f766e;">Est. monthly savings</td><td style="text-align:right;font-weight:700;color:#0f766e;">${formatUsd(snapshot.monthlySavingsUsd)} (${snapshot.savingsPercentage.toFixed(1)}%)</td></tr>`,
      `<tr><td style="padding:6px 0;color:#0f766e;">Est. annual savings</td><td style="text-align:right;font-weight:700;color:#0f766e;">${formatUsd(snapshot.annualSavingsUsd)}</td></tr>`,
      `</table>`,
      `<p><a href="${safeUrl}" style="display:inline-block;background:#0f766e;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;">View full report</a></p>`,
      `<p style="color:#64748b;font-size:12px;margin-top:16px;">${safeDisclaimer}</p>`,
      `</div>`,
    ].join("");

    const textTitle = report.title.replace(/[\r\n]+/g, " ").trim();
    const text = [
      textTitle,
      "TokenWise — LLM Cost Optimization Report (Meterline)",
      "",
      `Current monthly cost: ${formatUsd(snapshot.baselineMonthlyCostUsd)}`,
      `Optimized monthly cost: ${formatUsd(snapshot.optimizedMonthlyCostUsd)}`,
      `Est. monthly savings: ${formatUsd(snapshot.monthlySavingsUsd)} (${snapshot.savingsPercentage.toFixed(1)}%)`,
      `Est. annual savings: ${formatUsd(snapshot.annualSavingsUsd)}`,
      "",
      `View full report: ${shareUrl}`,
      "",
      snapshot.disclaimer,
    ].join("\n");

    try {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject: `TokenWise Savings Report: ${formatUsd(snapshot.monthlySavingsUsd)}/mo est. savings`,
          html,
          text,
        }),
        signal: AbortSignal.timeout(10_000),
      });

      const body = (await response.json().catch(() => null)) as {
        id?: unknown;
      } | null;

      if (!response.ok || typeof body?.id !== "string" || body.id.length === 0) {
        return {
          ok: false,
          status: 502,
          message:
            "Email provider could not confirm delivery. Your public share link remains available.",
        };
      }

      return { ok: true, messageId: body.id };
    } catch {
      return {
        ok: false,
        status: 503,
        message:
          "Email delivery service is temporarily unavailable. Your public share link remains available.",
      };
    }
  };
}

export interface SendReportEmailDeps {
  readonly env?: Record<string, string | undefined>;
  readonly securityConfig?: IntakeSecurityConfig;
  readonly rateLimitStore?: Pick<IntakeSecurityStore, "consumeRateLimit">;
  readonly reportStore?: ReportStore;
  readonly emailSender?: ResendEmailSender | null;
}

export async function handleSendReportEmailRequest(
  request: Request,
  deps: SendReportEmailDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;

  let rawBody: unknown;
  try {
    rawBody = await readBoundedJsonBody(request, MAX_EMAIL_BODY_BYTES);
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

  const parsed = SendReportEmailRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message:
            parsed.error.issues[0]?.message ?? "Check recipient email and report ID.",
        },
      },
      { status: 400 },
    );
  }

  const sender =
    deps.emailSender !== undefined
      ? deps.emailSender
      : createResendEmailSender(env);
  if (!sender) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SERVICE_DISABLED",
          message:
            "Email delivery is not configured yet (RESEND_API_KEY / EMAIL_FROM missing). Use the shareable link instead.",
        },
      },
      { status: 503 },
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
          message: "Database configuration is unavailable.",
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
            message: `Too many email requests. Please wait ${rate.retryAfterSeconds} seconds.`,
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

  const reportStore =
    deps.reportStore ?? createSupabaseReportStore(securityConfig);
  let report: SavedPublicReport | null;
  try {
    report = await reportStore.getPublicReport(parsed.data.shareSlug);
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SECURITY_UNAVAILABLE",
          message: "Could not load saved report.",
        },
      },
      { status: 503 },
    );
  }

  if (!report) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "Saved public report not found.",
        },
      },
      { status: 404 },
    );
  }

  const appUrl = (env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
  const shareUrl = `${appUrl}/r/${report.shareSlug}`;

  const sendResult = await sender({
    toEmail: parsed.data.toEmail,
    report,
    shareUrl,
  });
  if (!sendResult.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "PROVIDER_ERROR",
          message: sendResult.message,
        },
      },
      { status: sendResult.status },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      messageId: sendResult.messageId,
      sharePath: `/r/${report.shareSlug}`,
    },
    { status: 200 },
  );
}
