# TokenWise — Product Metrics & Guardrails (`METRICS.md`)

> **Status:** Day 6 measurement framework distinguishing **verified operational baselines (Days 1–6)** from **post-launch target funnel metrics**. **Zero live user traction, conversion rates, or production traffic metrics are fabricated or claimed.**

---

## 1. North Star Metric (Post-Launch Target)

- **Weekly Completed Optimization Analyses Shared or Exported:** Count of distinct deterministic optimization runs that result in a saved `/r/[slug]` share link, opt-in emailed summary, or Meterline advisory submission—measuring whether teams find the cost breakdown trustworthy enough to share with technical decision-makers.

---

## 2. Activation & Funnel Metrics (Pending Live User Traffic)

Once public launch outreach begins, success will be evaluated across four funnel stages without logging confidential prompts or personal emails in analytics:

1. **Landing → Calculator Activation:** Percentage of `/` visitors clicking `Calculate my savings`, `Open calculator`, or `Reproduce in calculator`.
2. **Intake Completion Rate (`Manual` vs. `Describe with AI`):** Share of `/calculator` sessions advancing from workload entry through `Review workload` to `Calculate savings`, tracking validation error rates and AI fallback usage.
3. **Assumption Engagement:** Frequency of `CalculatorAssumptions` edits (`cacheHitRatePercent`, `easyRequestPercent`) indicating active sensitivity modeling rather than passive browsing.
4. **Opt-In Conversion Rate:** Share of completed calculations generating a server-computed `saved_reports` row (`/r/[slug]`), Resend email send, or `lead_captures` request (`MeterlineCtaCard`).

---

## 3. Observed Technical & Cost Guardrail Baselines (Verified Pre-Launch)

The following technical and financial guardrails are implemented and measured in the repository and Vercel deployment:

- **Correctness & Reliability:** `126 / 126` Vitest unit and integration tests (`14` files), `11 / 11` real PostgreSQL 16 concurrency/RLS checks ([scripts/verify-postgres-security.mjs](scripts/verify-postgres-security.mjs)), `0` `npm audit` vulnerabilities, `0 px` desktop/mobile overflow, and `0` console/hydration errors.
- **Mobile Performance Baseline:** Post-optimization `a604fc9` Production mobile Lighthouse scored **`89` Performance** (`/`) and **`82` Performance** (`/calculator`) with **`100` Accessibility** and **`100` Best Practices** (`91` SEO resolved by adding `/robots.txt` returning `HTTP 200`, `Disallow: /api/`; performance optimization closed).
- **LLM Budget & Abuse Controls:** Persistent `5 req / 60s` HMAC-IP rate limiter, `16 KiB` / `4,000`-char request limits, `4,096` combined output+thinking cap, and atomic `$5.00 / day` UTC spend cap (`llm_budget_guard` halt). Observed `91de124` live Preview Example A settled at `$0.0009336` (`usageMetadata` estimate), while Production `POST /api/intake` stays gated off (`503 SERVICE_DISABLED`) until a native Google Cloud spend cap is configured.
