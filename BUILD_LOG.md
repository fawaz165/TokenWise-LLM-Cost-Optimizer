# TokenWise — Build Log (`BUILD_LOG.md`)

> **Note:** Entries are written after each development day finishes, recording confirmed working hours, shipped work, personal learning, blockers, and planned next steps. Day 2–6 entries will be added only on those respective days.

---

## Day 1 — 2026-12-17

**Hours worked:** Approximately 3 hours.

**Shipped today:** Initialized TokenWise using Next.js, TypeScript and Tailwind CSS. Created a pricing catalog covering 21 models across six LLM providers, a responsive landing page, a validated multi-workload calculator, LocalStorage persistence, GitHub Actions CI, 21 passing unit tests, six screenshots and 14 required documentation files, including drafts for upcoming milestones.

**Learned:** LLM pricing differs across providers, particularly in caching, batch processing and context-length thresholds. Learned the importance of verifying AI-generated research against official sources and validating implementation through automated and browser testing.

**Stuck on:** Dependency compatibility, inconsistent pricing information, React state hydration, Zod type compatibility and Chrome DevTools connectivity. Used AI-assisted debugging and verification to resolve these issues.

**Tomorrow:** Implement the deterministic cost calculation engine, model downgrade recommendations, caching, batch processing, routing, committed-capacity savings and comprehensive cost-engine tests.

---

## Day 2 — 2026-12-18

**Hours worked:** 5 hours

**Shipped today:**
- Deterministic baseline LLM cost engine.
- Task-specific, quality-aware model recommendation engine.
- Verified versus provisional recommendation safeguards.
- Five optimization strategies with provider-specific discount restrictions.
- Double-counting prevention and exact financial calculations.
- Calculator integration with optimization results.
- Configurable optimization assumptions.
- Per-workload recommendations and separate committed-capacity scenarios.
- Automated regression tests and technical documentation.

**Learned:** LLM cost optimization requires more than comparing model prices. Quality requirements, context limits, caching costs, batch eligibility and discount compatibility must be considered together. Exact financial arithmetic is important for producing consistent and trustworthy savings estimates.

**Stuck on:** Long-context pricing thresholds, provisional model compatibility, discount stacking, financial precision and Chrome DevTools connectivity.

**Tomorrow:** Complete outstanding browser verification, responsive UI fixes and Lighthouse testing, then implement natural-language workload intake and API security.

> **Note for Day 3 Build Log:** Verification and closeout work completed on `2026-12-19` (Milestone 4 push/CI, isolated headless Chrome/Playwright verification, screenshots, KPI overflow fix, backtick removal, Lighthouse retries, `64`-test closeout, and Day 2 docs closeout) is logged separately under `2026-12-19` in [DEVLOG.md](DEVLOG.md) and will be accounted for with Day 3's confirmed working hours.

---

## Day 3 — 2026-12-19

**Hours worked:** 7 hours

**Shipped today:**
- Completed `2026-12-19` Day 2 verification and closeout (Milestone 4 push/CI, Playwright desktop/mobile checks, KPI `@container` overflow fix, backtick removal, Lighthouse retries, `64`-test closeout, Day 2 `BUILD_LOG.md`).
- Day 3 Milestone 1: Integrated official `@google/genai@3.12.0` (`gemini-3.5-flash-lite`, `ThinkingLevel.MINIMAL`, `retryOptions.attempts = 1`, strict Zod draft schema, disabled `HTTP 503` endpoint).
- Day 3 Milestone 2 & Audit Fix: Added deterministic normalization (`intake-normalization.ts`), catalog resolution, strict provenance disjointness checks, prompt-injection framing, and restored `DEVLOG.md`/`RETRO.md` history.
- Day 3 Milestone 3 & Audit Fix: Built `/calculator` natural-language intake UI (`WorkloadInputMode`, `NaturalLanguageIntake`, `ExtractedWorkloadReview`, `IntakeErrorNotice`), client-safe adapter (`intake-client.ts`), behavioral helpers (`intake-workflow.ts`), and captured desktop/mobile/fallback/mocked screenshots.
- Day 3 Milestone 4 & Audit Fix: Added Supabase PostgreSQL security migration (`supabase/migrations/20261219000001_intake_security.sql`), `@supabase/supabase-js@2.120.1`, trusted HMAC IP hashing, bounded body streaming, atomic fixed-window rate limiting (`5 req / 60s`), `$5/day` atomic budget reservation/settlement, persistent global overrun halt (`llm_budget_guard`), and `114` passing Vitest tests across `12` files.

**Learned:** SDK TypeScript declarations do not guarantee runtime billing behavior. Separating extraction provenance from deterministic validation and keeping live endpoints gated until security controls are verified prevents costly mistakes.

**Stuck on:** Overwritten doc history caught during audit, provenance edge cases, unconditional proxy header trust, and offline sandbox registry/network blocks.

---

## Day 3 Follow-Up Verification — 2026-12-20

**Hours worked:** Accounted within December 20's confirmed 5-hour total below *(not double-counted; combined 2026-12-19 + 2026-12-20 total: 12 hours)*.

**Shipped:**
- Verified Supabase connectivity and zero-write PostgREST checks after migration apply (`HTTP 403 / 42501` direct table denials, `HTTP 401` unauthenticated RPC denial, `HTTP 400 / P0001` RPC guard rejections).
- Ran `11/11` real PostgreSQL 16 integration & concurrency checks via [`scripts/verify-postgres-security.mjs`](scripts/verify-postgres-security.mjs) in a disposable Docker container (removed cleanly afterward), pushed `f2b3f3d` and `fa4a2d4`, and verified GitHub Actions CI run `50597208946` succeeded.
- Verified official Gemini billing docs (`maxOutputTokens` combined pool, alerts vs native spend caps) and executed `3` capped live `gemini-3.5-flash-lite` smoke tests (`$0.003783` total actual spend, `thoughtsTokenCount: 0`, `countTokens + 1` input overhead), plus isolated headless Chrome E2E replay screenshot (`d3-ai-review-live-replay.png`).

---

## Day 4 — 2026-12-20

**Hours worked:** 5 hours *(final — covers all 2026-12-20 Day 3 follow-up verification, Day 4 Milestones 6–7, and evening Milestone 8 Supabase/Vercel/Resend/Option A Stage 1 setup; cumulative confirmed total across December 17–20: 20 hours)*.

**Shipped (`2026-12-20`):**
- Milestone 6: Installed `recharts` (`0 vulnerabilities`), added `chart-data.ts`, `SavingsCharts.tsx`, `MeterlineCtaCard.tsx`, `POST /api/leads`, and `supabase/migrations/20261220000001_leads.sql`.
- Milestone 7 & Pre-Push Security Audit: Added `supabase/migrations/20261220000002_reports.sql`, `report.ts` (`144`-bit `share_slug` + email-pattern blocking/replacement), server-side snapshot recomputation inside `POST /api/reports`, `GET /api/reports/[slug]`, server-only Resend email client (`POST /api/reports/email`), `/r/[slug]` share page, dynamic `ImageResponse` Open Graph preview, `SaveAndSharePanel.tsx`, and `122` passing automated tests across `14` files.
- Milestone 8 Stage 1 setup: Applied `20261220000001_leads.sql` and `20261220000002_reports.sql` in Supabase, deployed Production (`af664f1` / `a12015a`) to Vercel, verified live report/OG/rate-limit/Resend (`01a292e5-...`), and wired `createGeminiIntakeClient` behind `INTAKE_ENABLED=false`.

**Learned:** Accepting client-calculated financial snapshots in a public-report API creates a spoofing vector; recomputing snapshots deterministically on the server from canonical workloads and blocking email patterns in free-text titles/labels closes spoofing and email-exposure gaps (while requiring `noindex` and explicit user warnings because automated checks cannot guarantee full PII removal).

---

## Days 5–6 — 2026-12-21 *(Provisional — Day In Progress)*

**Hours worked:** 5 hours so far *(provisional — cumulative total so far across December 17–21: 25 hours [3h + 5h + 7h + 5h + 5h provisional])*.

**Shipped today (`2026-12-21`):**
- Diagnosed protected Preview deployment routing (`preview/gemini-test` vs `main`), shipped minimal intake UI fixes (`a41ffcd`), investigated `503 PROVIDER_ERROR` against smoke tests, and shipped targeted Gemini fixes (`91de124`: flat schema matching smoke tests, aligned `:countTokens`/`generateContent` payloads, sanitized `[TokenWise AI]` logs) while keeping Production `INTAKE_ENABLED=false`.
- Closed Milestone 8 (`62eff35`, CI `50790400846`) after verifying one authorized live protected Preview extraction on `91de124` (`Example A`, `HTTP 200`, `3.29s`, `1` workload Ready, settled `actual_pico_usd = 933,600,000` / `$0.0009336` estimate, daily `settled_pico_usd = 325,746,400,000`, `halted = false`, deterministic calculator transfer `$2,200` → `$1,402.50` / `36.3%` savings).
- Completed Milestone 9 fixes & QA locally (`ff28fa8`, `b3bfba4`, `d2ea7da`): eliminated duplicate rounded USD chart ticks (`computeUsdAxisTicks` + `formatUsdAxisTick`, screenshot `m9-charts-fixed.png`), lazy-loaded `SavingsCharts` / `OptimizationResultsPanel` / `ExtractedWorkloadReview` and disabled landing CTA prefetching (raising local `next start` mobile Lighthouse to `88` `/` and `93` `/calculator` Performance with `100` A11y/BP/SEO), updated landing copy, audited all 14 docs (framing earlier schema failure accurately as a suspected cause), and passed `npm ci`, `lint`, `typecheck`, `125` Vitest tests, `build`, `npm audit` (`0` vulnerabilities), and `git diff --check`.
- Completed Day 6 planning/script docs ([GTM.md](GTM.md), [UNIT_ECONOMICS.md](UNIT_ECONOMICS.md), [METRICS.md](METRICS.md), [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md), [DEMO_SCRIPT.md](DEMO_SCRIPT.md)), added `/robots.txt` (`Disallow: /api/` while leaving `/r/` crawlable for `noindex`), fixed relative markdown links, sharing privacy notices, `.gitignore` rules, landing Step 03 badge, and `v1.0.0` demo release status docs (`2a0a152`..`cc158a5`, CI `50833585200`, Vercel `CqijFvSiAr88FbQTqpZGSYwXo4aD`), and verified public repo + `14/14` required docs + Production `503 SERVICE_DISABLED`.

**Learned:** Grouping all `503` responses before checking `MISSING_CONFIG`/`INVALID_CONFIG` hides root causes, complex JSON Schemas accepted by `:countTokens` are suspected of failing constrained-decoding compilation on `generateContent`, and Next.js `<Link>` prefetching can pull heavy `/calculator` chart libraries onto `/` unless disabled or code-split.

**Next / Remaining:**
- Confirm final December 21 working hours to finalize this `BUILD_LOG.md` entry before final push.
- **Incomplete deliverable:** `0/3` customer interviews conducted in [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md) (honestly unstarted; zero responses or quotes fabricated).
- Clean up temporary `origin/preview/gemini-test` branch and old Preview deployments (`5zT2iU2zL7oSA8oA6cYgnzyWBxQ4`, `kwe8md99v`, `91de124` preview) when ready, keeping Production `INTAKE_ENABLED=false` unless a native Google Cloud spend cap is configured.
