# TokenWise — System Architecture (`ARCHITECTURE.md`)

**Status:** Days 1–6 Complete & Deployed (`https://token-wise-llm-cost-optimizer.vercel.app`; public AI intake intentionally gated `false`; `v1.0.0` demo video released; `0/3` customer interviews incomplete outside scope)
**Client:** Meterline

---

## 1. Current Architecture (Implemented — Day 1)

Day 1 establishes a cleanly layered Next.js App Router application with zero external API credentials:

- **Presentation & Routing (`src/app/`, `src/components/`):**
  - `/` (`src/app/page.tsx`): Static Server Component landing page composed of 10 sections (`HeroSection`, `IllustrativePreview` powered live by `optimizeWorkload(EXAMPLE_WORKLOADS[0])`, `ProvidersSection`, `ProblemSection`, `HowItWorksSection`, `StrategiesSection`, `PrivacySection`, `FinalCtaSection`, `Footer`, plus minimal Client Components `Navbar` and `FaqSection`).
  - `/calculator` (`src/app/calculator/page.tsx`): Server page shell hosting the Client Component `WorkloadCalculator`, `WorkloadCard`, `WorkloadSummaryReview`, `OptimizationResultsPanel`, `WorkloadResultCard`, and static `WorkloadGlossary`.
- **Domain Data & Pure Lookups (`src/data/pricing-catalog.ts`, `src/lib/pricing/catalog.ts`, `src/types/pricing.ts`):**
  - Declarative dataset of `6` providers and `21` calculation-ready models normalized to USD per 1M tokens (re-verified `2026-12-18`), preserving conditional thresholds, context/output caps, and explicit `supported` / `unsupported` / `unverified` flags.
- **Validation & Browser Persistence (`src/lib/validation/workload.ts`, `src/lib/storage/workload-storage.ts`, `src/types/workload.ts`):**
  - `WorkloadSchema`, `WorkloadListSchema`, and `CalculatorFormSchema` act as the single source of truth for runtime validation and TypeScript types (`z.infer`).
  - `workload-storage.ts` reads/writes a versioned JSON envelope (`tokenwise.workloads.v1`) after client mount hydration, strips unexpected keys via Zod before saving, and recovers cleanly from corrupted JSON, version mismatches, or blocked storage.
- **Deterministic Baseline, Recommendation & Optimization Engines (`src/lib/engine/`, `src/data/model-tiers.ts`, `src/types/engine.ts`, `src/types/recommendation.ts`, `src/types/optimization.ts` — Day 2 Milestones 1–3):**
  - `precision.ts`: Exact `BigInt` token arithmetic and `10^-12` (`picoUsd`) decimal-safe monetary calculations with zero intermediate rounding plus JSON-safe serialization DTOs.
  - `limits.ts`: Enforces combined `avgInputTokens + avgOutputTokens <= contextWindowTokens`, `avgOutputTokens <= maxOutputTokens` (marking unverified `null` output caps transparently), and whole-request long-context thresholds (`> 272K` OpenAI, `> 100K` Haiku 5.5).
  - `baseline.ts`: `calculateWorkloadBaseline` and `calculatePortfolioBaseline` compute standard on-demand monthly/annual spend estimates without optimization levers.
  - `recommendations.ts` + `model-tiers.ts`: `recommendWorkloadModels` and `recommendPortfolioModels` evaluate task-placed models across all 6 task categories and 3 quality requirements, never auto-applying provisional models to the primary recommended plan and reporting separate provisional upside.
  - `strategies/` (`downgrade.ts`, `caching.ts`, `batch.ts`, `routing.ts`, `committed-capacity.ts`), `optimization.ts` + `calculator-runner.ts`: Complete deterministic optimization pipeline evaluating competing allocation plans (`retain_current`, `model_downgrade`, `multi_tier_routing`) and per-segment non-double-counting discount modes (prompt caching with TTL writes/storage/floors/blocks, Batch API vs DeepSeek off-peak UTC, Groq/Mistral non-stacking isolation, and separate hypothetical 20% Meterline committed capacity), bridged cleanly to `/calculator` via `runCalculatorAnalysis` and `CalculatorAssumptionsSchema`.

---

## 2. Planned Final Architecture (Days 3–6)
- **Day 3 Milestones 1–2 — Server-Only Gemini Extraction, Normalization & Safeguards (Implemented, Public Endpoint Gated):**
  - `src/lib/ai/` (`config.ts`, `errors.ts`, `intake-schema.ts`, `intake-prompt.ts`, `intake-normalization.ts`, `gemini-client.ts`, `intake-service.ts`) + `src/types/intake.ts`: Official `@google/genai@3.12.0` wrapper using `gemini-3.5-flash-lite`, `ThinkingLevel.MINIMAL`, `responseJsonSchema`, `retryOptions.attempts = 1`, `AbortController` bounded timeout, strict `.strict()` Zod draft validation with `.superRefine` provenance + catalog resolution checks, unambiguous quantity/time-volume normalization, prompt-injection containment framing (`<workload_description>`), and `convertDraftToWorkload` boundary ensuring incomplete drafts never reach the Day 2 deterministic cost engine.
  - `src/app/api/intake/route.ts`: Intentionally returns HTTP `503` (`SERVICE_DISABLED`) without invoking Gemini until Milestone 4 durable per-IP rate limiting and atomic `$5/day` budget reservation are complete.
- **Day 3 Milestone 3 — Natural-Language Intake UI & Manual Fallback (Implemented, Public Endpoint Gated):**
  - Client-safe adapter (`src/lib/ai/intake-client.ts`) with zero server-only SDK imports, 3 illustrative examples, `4,000`-char client limit, `AbortSignal` cancellation, and friendly HTTP/network error mapping (`503`, `429`, budget exhaustion, `504`, `413`, `400`, `502`).
  - UI components (`WorkloadInputMode.tsx`, `NaturalLanguageIntake.tsx`, `ExtractedWorkloadReview.tsx`, `IntakeErrorNotice.tsx`) integrated into `WorkloadCalculator.tsx` without replacing manual entry or `localStorage` persistence. Raw natural-language descriptions stay in React session state only and are never persisted to `localStorage`.
  - Confirmation flow: Natural-language description → `POST /api/intake` → editable draft review (`Supplied`/`Inferred`/`Missing`/`Needs confirmation`/`Unsupported model` claims) → strict `convertDraftToWorkload` boundary → explicit **Add** / **Replace** / **Cancel** → existing **Validated workloads → Calculate savings** workflow (never auto-calculates).
- **Day 3 Milestone 4 — Durable Rate Limiting & Atomic Daily Budget (Implemented, Gated Off by Default):**
  - Version-controlled SQL migration: [`supabase/migrations/20261219000001_intake_security.sql`](supabase/migrations/20261219000001_intake_security.sql) creates `intake_rate_limits`, `llm_daily_budget`, and `llm_usage_events` with RLS enabled (default deny-all for `anon`/`authenticated`), exact `BIGINT` `pico_usd` monetary columns (`$5.00 = 5,000,000,000,000`), and three `SECURITY DEFINER` RPCs (`consume_intake_rate_limit`, `reserve_llm_daily_budget`, `settle_llm_daily_budget`) with `SET search_path = public, pg_temp` granted strictly to `service_role`.
  - Server-only security modules under `src/lib/security/`:
    - `config.ts`: Validates server env vars, rejects `INTAKE_DAILY_BUDGET_USD > 5`, defaults `INTAKE_ENABLED=false`.
    - `client-ip.ts`: Reads trusted platform headers (`x-vercel-forwarded-for`, `cf-connecting-ip`) or conservative shared fallback bucket (ignores spoofed `x-forwarded-for`), then HMAC-SHA256 hashes client identifiers so raw IPs are never stored.
    - `billing-bounds.ts`: Exact `BigInt` pico-USD upper-bound reservation and actual-usage cost math (`gemini-3.5-flash-lite`: `$0.30/1M` in, `$2.50/1M` out covering visible + thinking).
    - `body-reader.ts`: Streaming bounded JSON reader (`16 KiB` ceiling) that never trusts `Content-Length` alone.
    - `security-store.ts`: Production Supabase RPC adapter (fails closed on errors/timeouts; never falls back to in-memory) plus clearly labeled unit-test double (`createInMemorySecurityStoreForTests`).
    - `intake-guard.ts`: Enforces full pipeline on `POST /api/intake` (`INTAKE_ENABLED` gate → bounded body read → Zod schema → HMAC IP → fixed-window `5 req / 60s` rate limit → atomic `$5/day` UTC reservation → Gemini call → idempotent settlement pinning pre-midnight events to their original `budget_date`, retaining full reservation on uncertain timeouts/errors, and halting date row on cost overrun).
  - Real PostgreSQL 16 concurrency, RLS, permission, duplicate-race, settlement reconciliation, UTC rollover, and global overrun-halt tests were executed and passed (`11/11`) via `scripts/verify-postgres-security.mjs` against a disposable local Docker container (`2026-12-20`), while live Supabase migration presence and `service_role` least-privilege denials (`HTTP 403 / 42501`) were verified via zero-write PostgREST probes. Live Gemini `countTokens`/thinking-token billing guarantees remain pending before setting `INTAKE_ENABLED=true`.
- **Day 4 Milestone 6 — Savings Visualizations & Meterline Lead Capture (Implemented):**
  - `src/lib/engine/chart-data.ts` + `src/components/calculator/SavingsCharts.tsx`: Pure visualization adapter feeding responsive Recharts `BarChart` views strictly from `PortfolioOptimizationResult` (zero duplicated financial math; separate 20% committed-capacity scenario excluded from strategy bars).
  - `src/lib/validation/lead.ts`, `src/lib/security/lead-store.ts`, `src/app/api/leads/route.ts`, `src/components/calculator/MeterlineCtaCard.tsx`, and `supabase/migrations/20261220000001_leads.sql`: Validated lead capture with bounded body reader (`8 KiB`), `extractTrustedClientIp(headers, env.VERCEL === "1")`, persistent per-IP rate limiting (`consume_intake_rate_limit`), RLS deny-all `lead_captures` table, and `SECURITY DEFINER` RPC `record_lead_capture`. Fails closed with `503` until the migration is applied.
- **Day 4 Milestone 7 — Saved Reports, Public Sharing, Email & OG Images (Implemented):**
  - `supabase/migrations/20261220000002_reports.sql` creates `public.saved_reports` (RLS deny-all, `SECURITY DEFINER` RPCs `save_public_report` and `get_public_report_by_slug` returning public rows only).
  - `src/lib/validation/report.ts` + `src/lib/security/report-store.ts` enforce `144`-bit `share_slug` entropy, reject email PII in public titles/labels, and **recompute `PublicReportSnapshot` deterministically on the server** from canonical `workloads` + `assumptions` so clients cannot manipulate saved financial figures.
  - `src/app/api/reports/route.ts`, `src/app/api/reports/[slug]/route.ts`, `src/lib/email/resend-client.ts`, and `src/app/api/reports/email/route.ts` provide bounded, rate-limited APIs and server-only Resend delivery (succeeds only on HTTP 2xx + message `id`; on Resend's unverified `onboarding@resend.dev` sandbox tier, delivery is restricted to the registered account owner's email address).
  - `src/app/r/[slug]/page.tsx`, `src/app/r/[slug]/opengraph-image.tsx`, and `src/components/calculator/SaveAndSharePanel.tsx` deliver public sharing, dynamic `ImageResponse` OG cards, and copy/email controls.
- **Day 5–6 — Abuse Protection, Production Deployment & Closeout (Implemented & Live):**
  - Database-backed IP/session rate limiting, daily LLM reservation ledger (`$5/day`), mobile Lighthouse bundle optimization (`next/dynamic` + `prefetch={false}`), `/robots.txt`, `/r/[slug]` `noindex`, Vercel Production deployment (`INTAKE_ENABLED=false`), and `v1.0.0` demo release.

---

## 3. System Architecture Diagram (Live Production vs. Protected Preview Gated)

```mermaid
flowchart TB
  User["User Browser (Desktop / Mobile)"]

  subgraph Implemented["Implemented & Live in Production (Days 1 - 5)"]
    Landing["/ Landing Page (Server Components, prefetch=false on CTA)"]
    CalcUI["/calculator Form & Deterministic Review (Lazy Charts/Results via next/dynamic)"]
    Zod["Zod Validation & Types (src/lib/validation)"]
    Catalog["Verified Pricing Catalog (21 Models, 6 Providers)"]
    LocalStore["Versioned localStorage (tokenwise.workloads.v1)"]
    BaselineEngine["Baseline Cost Engine (BigInt + pico-USD)"]
    RecEngine["Quality-Aware Model Recommendations"]
    OptEngine["5-Strategy Optimizer (No Double Counting)"]
    Charts["Recharts Cost & Strategy Charts (Dynamic Chunk)"]
    Supabase["Supabase PostgreSQL (Leads & Saved Reports RPCs)"]
    ShareRoute["/r/[slug] Public Report + ImageResponse OG"]
    Resend["POST /api/reports/email (Resend Server-Only)"]
  end

  subgraph Gated["Implemented & Verified on Protected Preview (Gated Off in Production)"]
    IntakeAPI["POST /api/intake (HTTP 503 SERVICE_DISABLED unless INTAKE_ENABLED=true)"]
    RateLimit["Supabase Rate Limit (5/60s) & $5/day Atomic Budget Guard"]
    Gemini["Gemini 3.5 Flash-Lite (Structured JSON Extraction Only)"]
  end

  User --> Landing
  User --> CalcUI
  Landing -->|"Calculate my savings CTA"| CalcUI
  Landing -->|"Live illustrative engine run"| OptEngine
  Landing -.->|"Reads provider counts"| Catalog
  CalcUI --> Zod
  CalcUI -->|"Filtered dropdowns"| Catalog
  CalcUI <-->|"Hydration-safe draft sync"| LocalStore
  Zod --> BaselineEngine
  Catalog --> BaselineEngine
  BaselineEngine --> RecEngine
  Catalog -->|"Task-tier quality matrix"| RecEngine
  RecEngine --> OptEngine
  Catalog -->|"Cache, batch & off-peak rules"| OptEngine
  OptEngine -->|"Deterministic KPIs, strategy & workload cards"| CalcUI
  OptEngine --> Charts
  OptEngine -->|"Opt-in server-computed save"| Supabase
  Supabase --> ShareRoute
  OptEngine -->|"Opt-in sanitized summary"| Resend

  User -.->|"Protected Preview / gated intake"| IntakeAPI
  IntakeAPI -.-> RateLimit
  IntakeAPI -.-> Gemini
  Gemini -.->|"Validated via Zod"| Zod
```

### Optimization Pipeline Order & Double-Counting Prevention (Milestone 3)

1. **Baseline (`baseline.ts`):** Computes standard on-demand cost (`baselineMonthlyCostPicoUsd`) without any discount multipliers.
2. **Quality-Aware Allocation (`downgrade.ts`, `routing.ts`):** Evaluates three mutually exclusive traffic allocation plans: `retain_current`, verified `model_downgrade` candidates (excluding `provisional` entries from automatic primary application), and competing `multi_tier_routing` (`40%` default easy split, disabled under `must_stay_frontier`).
3. **Non-Greedy Per-Segment Discount Selection (`caching.ts`, `batch.ts`):** Evaluates all four valid discount modes (`none`, `cache_only`, `async_only`, `async_plus_cache`) per homogeneous request slice rather than locking greedily into an uncached downgrade before testing caching:
   - When `batchStacksWithCache === true` (OpenAI, Anthropic, Google Gemini), Batch API cuts standard and cached read/write rates symmetrically (storing explicit Gemini 3.5 Flash-Lite `$1/1M/hr` storage once per workload slice).
   - When `batchStacksWithCache === false` (Groq) or `null` (Mistral), Batch and Prompt Caching apply only to disjoint slices (`batchEligiblePercent` vs remaining realtime requests), guaranteeing zero stacking on the same request.
   - DeepSeek excludes `batch_processing` and applies `deepseek_off_peak` separately to a conservative `50%` (configurable) schedulable share of batch-eligible traffic.
4. **Telescoping Incremental Attribution:** Records `downgrade` or `routing` (`baseline - uncachedAllocationCost`), then `batch` or `deepseek_off_peak` (`uncachedAllocationCost - afterAsyncCost`), then `prompt_caching` (`afterAsyncCost - finalCost`), ensuring non-negative terms that sum strictly to `baseline - finalCost`.
5. **Separate Illustrative Scenario (`committed-capacity.ts`):** Computes Meterline's hypothetical `20%` flat discount off baseline list-price spend strictly separately from primary optimization totals.

---

## 4. Data Flow

1. **Manual Intake & Deterministic Analysis (Live in Production):**
   User edits workload rows in `WorkloadCalculator` → RHF + `zodResolver(CalculatorFormSchema)` validates fields and provider/model catalog membership → valid edits serialize into `localStorage` (`tokenwise.workloads.v1`) and invalidate any prior results so stale totals cannot remain visible → **Review workload** opens `WorkloadSummaryReview` → **Calculate savings** calls `runCalculatorAnalysis` (`calculatePortfolioBaseline` + `optimizePortfolio`) and renders lazily loaded `OptimizationResultsPanel` + `SavingsCharts` + `WorkloadResultCard` with editable `CalculatorAssumptions` and separate committed-capacity comparison.
2. **Natural-Language Intake (Verified on Protected Preview; Gated `false` on Production):**
   User submits plain-English workload description → `POST /api/intake` checks `INTAKE_ENABLED=true`, rate limit (`5 req / 60s`), `:countTokens`, and atomic `$5/day` UTC reservation → `gemini-3.5-flash-lite` extracts candidate draft JSON → server normalizes & validates against `IntakeExtractionPayloadSchema` → user reviews and confirms fields in `/calculator` before deterministic calculation.
3. **Optimization & Report Sharing (Live in Production):**
   Validated workloads + `PRICING_MODELS` enter the deterministic engine → rendered with dynamic Recharts charts → optionally saved via `POST /api/reports` (recomputed deterministically server-side in Supabase) for public `/r/[slug]` sharing, `/r/[slug]/opengraph-image`, or opt-in Resend email delivery.

---

## 5. Stack Justification

- **Next.js App Router (v16) + React 19:** Keeps marketing and methodology content zero-JS on the server while supporting Route Handlers and dynamic OG generation (`ImageResponse`) in one deployable unit on Vercel.
- **TypeScript Strict Mode + Zod:** Single-source-of-truth runtime schemas eliminate drift between client forms, browser storage, future LLM extraction, and deterministic cost math.
- **React Hook Form (`useFieldArray`):** Isolates per-field re-renders across multi-workload forms (`1–10` cards) with clean Zod resolver integration.
- **Tailwind CSS v4:** Small CSS footprint, utility-first responsive layout, and built-in `prefers-reduced-motion` support.
- **Vitest:** Fast TypeScript unit testing without heavy browser harness overhead for pure domain, validation, and storage logic.

---

## 6. Server & Client Boundaries

- **Server Components (default):** `RootLayout`, `HomePage`, all landing sections except `Navbar` and `FaqSection`, `CalculatorPage`, `WorkloadGlossary`, and `Footer`.
- **Client Components (`"use client"`):** Strictly bounded to `Navbar` (mobile drawer state), `FaqSection` (accordion state), `WorkloadCalculator` (RHF + `localStorage` hydration), `WorkloadCard`, `WorkloadSummaryReview`, `NaturalLanguageIntake`, and dynamically loaded (`next/dynamic`) leaves (`ExtractedWorkloadReview`, `OptimizationResultsPanel`, `SavingsCharts`) so `/` and initial `/calculator` loads never parse `recharts` or heavy review UI upfront.
- **Strict Server-Only Boundaries:** `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `INTAKE_IP_HASH_SECRET`, and `RESEND_API_KEY` are never exposed to client bundles.

---

## 7. Security Considerations & Known Boundaries

- **`localStorage` hygiene:** Only structured workload metrics (`id`, optional short `name`, provider/model IDs, counts, percentages, enums) pass `WorkloadListSchema` before saving—emails, credentials, and raw prompts are never persisted locally.
- **Input hardening:** Safe integer bounds (`<= 1B` requests/mo, `<= 2M` tokens/request), `Number.isFinite` checks, bounded request body readers (`4 KiB`–`64 KiB`), and `BigInt` aggregation prevent `NaN`/`Infinity`/overflow and memory-exhaustion bugs.
- **LLM & API security:** Prompt-injection containment (untrusted text isolated from `systemInstruction`, validated strictly by Zod), trusted-platform HMAC IP rate limiting (`5 req / 60s`), `countTokens` preflight checks, and an atomic `$5/day` UTC budget circuit breaker (`llm_budget_guard`), with Production `INTAKE_ENABLED=false` until a native Google Cloud spend cap is configured.
- **Public report sharing & PII limitation (`/r/[slug]`):** `POST /api/reports` recomputes snapshots deterministically on the server from canonical workloads, marks `/r/[slug]` metadata `noindex, nofollow` (`/robots.txt` disallows `/api/` while leaving `/r/` crawlable so search engines can observe `noindex`), excludes raw prompts/IPs, and blocks/replaces email-address patterns. However, regex checks **cannot guarantee full PII removal** from user-entered report titles or workload labels; `SaveAndSharePanel` displays an explicit privacy notice before saving.
- **Email relay / abuse limitation (`POST /api/reports/email`):** Resend's sandbox (`onboarding@resend.dev`) permits delivery only to the account owner's email. With a verified custom sending domain (`EMAIL_FROM`), callers holding a valid `shareSlug` can trigger emails to user-supplied `toEmail` addresses bounded by per-IP rate limiting (`5 req / 60s`) and `ShareSlugSchema`—no CAPTCHA or per-recipient throttle exists yet.
- **Client-supplied lead estimates (`POST /api/leads`):** Validates input shapes and bounds (`workloadCount: 1..10`, `estimatedMonthlySavingsUsd >= 0`) via `LeadCaptureSchema`, but persists self-reported estimates from `MeterlineCtaCard` without re-running the cost engine on the server (unlike `POST /api/reports`).

---

## 8. Implemented LLM Cost & Latency Controls (`gemini-3.5-flash-lite`)

- Uses `gemini-3.5-flash-lite` (`ThinkingLevel.MINIMAL`, `includeThoughts: false`, `maxOutputTokens: 4096` combined cap, `retryOptions.attempts = 1`, `15s` bounded timeout) strictly for single-shot structured JSON extraction—never cost math.
- Enforces `4,000`-char input limit, per-IP rate limits (`5 req / 60s`), `:countTokens` preflight verification, and atomic `$5/day` UTC spend circuit breaking with graceful fallback to manual entry on `503`/`429`.

---

## 9. Preliminary Scaling Considerations (10,000 Reports / Day)

- **Compute & Static Assets:** Landing and catalog pages are statically prerendered/CDN-cached; deterministic cost engine runs in `< 1 ms` per request with zero external database joins needed for the pricing catalog (bundled in-memory).
- **Database (`~10K` writes/day ≈ `0.12` avg writes/sec):** Easily handled by a single PostgreSQL instance (Supabase). Index `reports(slug)` uniquely and `rate_limits(key, window_start)` with periodic cleanup of expired rate-limit rows.
- **OG Images & Email:** Cache generated `ImageResponse` cards at the edge (`Cache-Control: public, max-age=86400, immutable` per immutable report snapshot) and dispatch Resend emails asynchronously with idempotency keys and request timeouts.
