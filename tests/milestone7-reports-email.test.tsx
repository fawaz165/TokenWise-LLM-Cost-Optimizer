import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { generateMetadata as generatePublicReportMetadata } from "@/app/r/[slug]/page";
import { SaveAndSharePanel } from "@/components/calculator/SaveAndSharePanel";
import {
  createResendEmailSender,
  handleSendReportEmailRequest,
} from "@/lib/email/resend-client";
import { runCalculatorAnalysis } from "@/lib/engine/calculator-runner";
import {
  createInMemoryReportStoreForTests,
  handleGetPublicReportRequest,
  handleSaveReportRequest,
} from "@/lib/security/report-store";
import { createInMemorySecurityStoreForTests } from "@/lib/security/security-store";
import { EXAMPLE_WORKLOADS } from "@/lib/utils/workloads";
import {
  buildPublicReportSnapshot,
  generateShareSlug,
  PublicReportSnapshotSchema,
  SHARE_SLUG_REGEX,
} from "@/lib/validation/report";

const TEST_SECURITY_CONFIG = {
  intakeEnabled: false,
  supabaseUrl: "https://example.supabase.co",
  supabaseServiceRoleKey: "service-role-test-key-never-real",
  ipHashSecret: "hmac-secret-test-value-at-least-16-chars",
  rateLimitRequests: 5,
  rateLimitWindowSeconds: 60,
  dailyBudgetUsd: 5,
  maxBodyBytes: 16_384,
  dbTimeoutMs: 5_000,
};

function getSampleSnapshot() {
  const res = runCalculatorAnalysis([...EXAMPLE_WORKLOADS]);
  if (!res.ok) throw new Error("Expected valid example analysis");
  return { opt: res.data.optimization, snapshot: buildPublicReportSnapshot(res.data.optimization) };
}

describe("Milestone 7 — Saved Reports, Public Sharing, OG Preview & Resend Email", () => {
  it("generates non-guessable slugs and strictly sanitizes public report snapshots against PII", () => {
    const slugs = new Set(Array.from({ length: 20 }, () => generateShareSlug()));
    expect(slugs.size).toBe(20);
    for (const s of slugs) {
      expect(SHARE_SLUG_REGEX.test(s)).toBe(true);
    }

    const { snapshot } = getSampleSnapshot();
    expect(PublicReportSnapshotSchema.safeParse(snapshot).success).toBe(true);

    // Reject extra unexpected / PII keys
    expect(
      PublicReportSnapshotSchema.safeParse({
        ...snapshot,
        userEmail: "secret@company.com",
      }).success,
    ).toBe(false);
    expect(
      PublicReportSnapshotSchema.safeParse({
        ...snapshot,
        rawPrompt: "confidential text",
      }).success,
    ).toBe(false);
    // Reject email PII embedded inside free-text workload label
    expect(
      PublicReportSnapshotSchema.safeParse({
        ...snapshot,
        workloads: [
          {
            ...snapshot.workloads[0]!,
            label: "Contact alice@company.com for details",
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("recomputes report snapshots server-side, blocks spoofed client financials & email PII in titles, enforces limits, and hides private reports", async () => {
    const rateStore = createInMemorySecurityStoreForTests();
    const reportStore = createInMemoryReportStoreForTests();

    // Oversized body -> 413
    const huge = await handleSaveReportRequest(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "x".repeat(70_000),
          workloads: [...EXAMPLE_WORKLOADS],
        }),
      }),
      { securityConfig: TEST_SECURITY_CONFIG, rateLimitStore: rateStore, reportStore },
    );
    expect(huge.status).toBe(413);

    // Reject client-spoofed financial snapshot (cannot submit fake savings)
    const spoofed = await handleSaveReportRequest(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Fake Savings",
          snapshot: { monthlySavingsUsd: 9999999 },
        }),
      }),
      { securityConfig: TEST_SECURITY_CONFIG, rateLimitStore: rateStore, reportStore },
    );
    expect(spoofed.status).toBe(400);

    // Reject email PII in public report title -> 400
    const emailTitle = await handleSaveReportRequest(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Report for ceo@privatecompany.com",
          workloads: [...EXAMPLE_WORKLOADS],
        }),
      }),
      { securityConfig: TEST_SECURITY_CONFIG, rateLimitStore: rateStore, reportStore },
    );
    expect(emailTitle.status).toBe(400);

    // Save public report from canonical workloads -> 201 and exact server-computed math
    const pubRes = await handleSaveReportRequest(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-vercel-forwarded-for": "198.51.100.1" },
        body: JSON.stringify({
          title: "Q4 Cost Audit",
          isPublic: true,
          workloads: [...EXAMPLE_WORKLOADS],
        }),
      }),
      {
        env: { VERCEL: "1" },
        securityConfig: TEST_SECURITY_CONFIG,
        rateLimitStore: rateStore,
        reportStore,
      },
    );
    expect(pubRes.status).toBe(201);
    const pubBody = (await pubRes.json()) as { shareSlug: string; sharePath: string };
    expect(pubBody.sharePath).toBe(`/r/${pubBody.shareSlug}`);

    // Retrieve public report -> 200 and verify deterministic baseline ($39,800.00)
    const getOk = await handleGetPublicReportRequest(pubBody.shareSlug, {
      securityConfig: TEST_SECURITY_CONFIG,
      reportStore,
    });
    expect(getOk.status).toBe(200);
    const getJson = (await getOk.json()) as {
      ok: boolean;
      report: { title: string; snapshot: { baselineMonthlyCostUsd: number } };
    };
    expect(getJson.report.title).toBe("Q4 Cost Audit");
    expect(getJson.report.snapshot.baselineMonthlyCostUsd).toBe(39_800);

    // Save private report -> NOT retrievable via public lookup (404)
    const privRes = await handleSaveReportRequest(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-vercel-forwarded-for": "198.51.100.2" },
        body: JSON.stringify({
          title: "Private Audit",
          isPublic: false,
          workloads: [...EXAMPLE_WORKLOADS],
        }),
      }),
      {
        env: { VERCEL: "1" },
        securityConfig: TEST_SECURITY_CONFIG,
        rateLimitStore: rateStore,
        reportStore,
      },
    );
    expect(privRes.status).toBe(201);
    const privBody = (await privRes.json()) as { shareSlug: string };
    const getPriv = await handleGetPublicReportRequest(privBody.shareSlug, {
      securityConfig: TEST_SECURITY_CONFIG,
      reportStore,
    });
    expect(getPriv.status).toBe(404);

    // Invalid slug -> 400
    const badSlug = await handleGetPublicReportRequest("bad", {
      securityConfig: TEST_SECURITY_CONFIG,
      reportStore,
    });
    expect(badSlug.status).toBe(400);

    // Missing valid slug -> 404
    const missingSlug = await handleGetPublicReportRequest(generateShareSlug(), {
      securityConfig: TEST_SECURITY_CONFIG,
      reportStore,
    });
    expect(missingSlug.status).toBe(404);
  });

  it("fails closed when Resend is unconfigured and reports email success ONLY after provider returns 2xx with message id", async () => {
    const { snapshot } = getSampleSnapshot();
    const rateStore = createInMemorySecurityStoreForTests();
    const reportStore = createInMemoryReportStoreForTests();
    const slug = generateShareSlug();
    await reportStore.saveReport({
      shareSlug: slug,
      title: "Shared Summary",
      isPublic: true,
      snapshot,
    });

    // Missing RESEND_API_KEY / EMAIL_FROM -> 503
    expect(createResendEmailSender({})).toBeNull();
    const unconfigured = await handleSendReportEmailRequest(
      new Request("http://localhost:3000/api/reports/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: "user@example.com", shareSlug: slug }),
      }),
      {
        env: {},
        securityConfig: TEST_SECURITY_CONFIG,
        rateLimitStore: rateStore,
        reportStore,
      },
    );
    expect(unconfigured.status).toBe(503);

    // Provider returns 200 without message id -> 502 (never fake success!)
    const noIdSender = createResendEmailSender(
      { RESEND_API_KEY: "re_test_key", EMAIL_FROM: "reports@example.com" },
      async () => new Response(JSON.stringify({}), { status: 200 }),
    );
    const noIdRes = await handleSendReportEmailRequest(
      new Request("http://localhost:3000/api/reports/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: "user@example.com", shareSlug: slug }),
      }),
      {
        env: { VERCEL: "1" },
        securityConfig: TEST_SECURITY_CONFIG,
        rateLimitStore: rateStore,
        reportStore,
        emailSender: noIdSender,
      },
    );
    expect(noIdRes.status).toBe(502);

    // Provider returns 200 with confirmed message id -> 200
    const okSender = createResendEmailSender(
      { RESEND_API_KEY: "re_test_key", EMAIL_FROM: "reports@example.com" },
      async () =>
        new Response(JSON.stringify({ id: "msg_confirmed_123" }), { status: 200 }),
    );
    const okRes = await handleSendReportEmailRequest(
      new Request("http://localhost:3000/api/reports/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: "user@example.com", shareSlug: slug }),
      }),
      {
        env: { VERCEL: "1" },
        securityConfig: TEST_SECURITY_CONFIG,
        rateLimitStore: rateStore,
        reportStore,
        emailSender: okSender,
      },
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { ok: boolean; messageId: string };
    expect(okJson.messageId).toBe("msg_confirmed_123");
  });

  it("renders SaveAndSharePanel with explicit public sharing privacy notice and sets noindex on /r/[slug] metadata", async () => {
    const { opt } = getSampleSnapshot();
    const html = renderToStaticMarkup(
      <SaveAndSharePanel result={opt} workloads={[...EXAMPLE_WORKLOADS]} />,
    );
    expect(html).toContain("Save, share, or email this report");
    expect(html).toContain("accessible to anyone with the generated URL");
    expect(html).toContain("cannot guarantee full PII removal");
    expect(html).toContain("Save &amp; get share link");

    const metadata = await generatePublicReportMetadata({
      params: Promise.resolve({ slug: "invalid-slug" }),
    });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
