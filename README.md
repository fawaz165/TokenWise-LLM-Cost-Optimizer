# TokenWise — LLM Cost Optimizer

**TokenWise** is a free web application built for **Meterline** that helps developers, startup founders, and engineering teams measure and reduce their Large Language Model (LLM) API expenses without compromising task-specific quality requirements. It combines a verified multi-provider rate-card catalog with deterministic workload validation and computes monthly/annual savings across model downgrades, prompt caching, asynchronous batching, DeepSeek off-peak UTC scheduling, multi-tier routing, and illustrative committed capacity.

- **Live Production App:** https://token-wise-llm-cost-optimizer.vercel.app
- **Demo Video (GitHub Release v1.0.0):** https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/releases/tag/v1.0.0

---

## Intended Target Users

- **Backend & AI engineers** shipping LLM-powered features who default to flagship models and want clear, task-matched alternatives.
- **Startup founders & technical leads** auditing monthly API spend before scaling traffic.
- **Engineering teams** comparing caching rules, batch discounts, and context-length pricing cliffs across providers.

---

## Current Functionality (Days 1–5 Milestones 1–9 Implemented & Deployed)

- **Responsive Fintech SaaS Landing Page (`/`):**
  - Ten-section layout covering hero, reproducible engine-generated illustrative workload breakdown (`EXAMPLE_WORKLOADS[0]`), six provider categories (no official partnerships claimed), overspend problem analysis, three-step workflow, five optimization strategies, privacy & transparency commitments, accessible five-item FAQ accordion, and final CTA/footer.
- **Verified Official LLM Pricing Catalog (`src/data/pricing-catalog.ts`, `PRICING_SOURCES.md`):**
  - **21 calculation-ready models** across **6 providers** (OpenAI, Anthropic, Google Gemini, Mistral AI, DeepSeek, and Groq hosted open-weight), verified `2026-12-18`.
  - Tracks input/output rates per 1M tokens in USD, cache read/write prices, minimum cacheable prefix lengths, Batch API discounts and non-stacking rules, and conditional context/time thresholds without disguising missing data as `$0`.
- **Task-Specific Quality Tier Research (`MODEL_TIERS.md`, `src/data/model-tiers.ts`):**
  - Maps models across six workload task types (`chat`, `classification_extraction`, `summarisation`, `code_generation`, `rag_qa`, `agentic_multi_step`) into `Frontier`, `Capable`, and `Economy` tiers with explicit `Evidence-backed`, `Provisional`, and `Pending research` tags.
- **Validated Multi-Workload Calculator & Deterministic Savings Results (`/calculator`):**
  - Enter up to `10` workloads per session with provider-filtered model selection, monthly requests (`1` to `1,000,000,000`), average input/output tokens (`0` to `2,000,000`, non-zero sum), task type, quality requirement, repeated input prefix `%`, and batch eligibility `%`.
  - Review validated workloads with `BigInt` aggregate token math, click **Calculate savings** to run `calculatePortfolioBaseline` + `optimizePortfolio`, inspect 4 KPI summary cards, reconciled incremental strategy breakdowns, per-workload trade-offs, up to 3 `Verified` vs `Provisional` alternatives, editable Advanced Assumptions, and a separate illustrative `20%` Meterline committed-capacity benchmark.
  - Editing any workload immediately clears stale results so outdated figures are never shown as current, and valid drafts persist locally in `localStorage` (`tokenwise.workloads.v1`).
- **Natural-Language Workload Intake UI & Manual Fallback (`/calculator` — Day 3 Milestones 1–3):**
  - Accessible `Manual entry` / `Describe with AI` tab switcher preserving existing workloads and results across switches.
  - Features a `4,000`-character textarea with live counter, privacy notice, three synthetic illustrative examples (populating text only, never auto-submitting), request cancellation, stale-response protection, and graceful manual fallback.
  - Includes editable draft review (`ExtractedWorkloadReview`) displaying `Supplied`, `Inferred`, `Missing`, `Needs confirmation`, and `Unsupported model` states with icons + text, conversion assumptions, `convertDraftToWorkload` validation, and explicit **Add extracted workloads** / **Replace existing workloads** / **Cancel** choices enforcing the `10`-workload cap.
  - **Current limitation (Production security posture):** Live `POST /api/intake` stays intentionally disabled on public Production (`INTAKE_ENABLED=false`, returning `HTTP 503 SERVICE_DISABLED`) even though Milestone 4 Supabase PostgreSQL security controls (`11/11` real PostgreSQL checks passed), Milestone 5 smoke tests (`$0.003783` total actual estimate across `3` calls), and Milestone 8 protected Vercel Preview live Example A extraction (`2026-12-21`, commit `91de124`, `HTTP 200`, `3.29s`, settled `actual_pico_usd = 933,600,000` / `$0.0009336` usage-based estimate) succeeded. Enabling public Production traffic requires an explicit native Google Cloud Gemini API spend cap configuration. Manual entry works completely offline without credentials.
- **Savings Visualizations & Meterline CTA (Day 4 Milestone 6):**
  - Responsive Recharts bar charts (`SavingsCharts.tsx`, `src/lib/engine/chart-data.ts`) compare current vs. optimized monthly spend per workload and display reconciled incremental strategy savings directly from the deterministic optimization engine.
  - Dark-slate Meterline conversion card (`MeterlineCtaCard.tsx`) with Zod-validated lead capture (`POST /api/leads`), bounded body streaming (`8 KiB`), persistent per-IP rate limiting (`5 req / 60s`), and fail-closed `503` handling. Requires applying `supabase/migrations/20261220000001_leads.sql` before live lead storage is active.
- **Saved Reports, Public Sharing, Email & OG Previews (Day 4 Milestone 7):**
  - Cryptographic non-guessable share slugs (`144`-bit base64url) backed by `supabase/migrations/20261220000002_reports.sql` (`saved_reports` RLS deny-all + `save_public_report` / `get_public_report_by_slug` RPCs).
  - Explicitly sanitized snapshots (`PublicReportSnapshotSchema`), read-only `/r/[slug]` share page with `noindex, nofollow`, dynamic `1200x630` `ImageResponse` Open Graph preview (`/r/[slug]/opengraph-image`), and server-only Resend email delivery (`POST /api/reports/email`, fails closed with `503` when `RESEND_API_KEY` / `EMAIL_FROM` are absent).
  - **Resend recipient restriction:** Verified live against Vercel on `2026-12-20` (`HTTP 200`, Resend message ID `01a292e5-a61d-7d97-881a-2bbc8cad9b26`, confirmed inbox delivery). On Resend's free tier without a verified custom sending domain (`onboarding@resend.dev`), Resend only permits sending emails to the Resend account owner's registered email address; evaluators can still save and open public `/r/[slug]` links universally without a custom domain.

---

## Technology Stack

- **Framework:** Next.js `16.5.3` (App Router, Turbopack)
- **Language:** TypeScript `5.9.3` (strict mode)
- **UI & Styling:** React `19.3.1`, Tailwind CSS `4.3.5`, Lucide React `1.94.0`
- **Validation & Forms:** Zod `4.6.7`, React Hook Form `7.93.0`, `@hookform/resolvers` `7.0.22`
- **Testing & Quality:** Vitest `5.1.2`, ESLint `9.39.5` (`eslint-config-next`), GitHub Actions CI
- **Persistence & Backend Services:** Browser `localStorage` for local drafts (zero credentials required); optional Supabase PostgreSQL (rate limiting, `$5/day` budget ledger, saved reports, lead capture), Resend transactional email, and gated Gemini extraction (`gemini-3.5-flash-lite`)

---

## Installation & Local Execution

### Prerequisites
- Node.js `22.x` LTS (developed on `v22.16.0`)
- npm `10.x` (developed on `10.9.2`)

### Steps
```bash
git clone https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer.git
cd TokenWise-LLM-Cost-Optimizer
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser (or [http://localhost:3000/calculator](http://localhost:3000/calculator)).

On Windows, you can also double-click `start-tokenwise.bat` at the repository root to install dependencies if needed, start the dev server, and open `http://localhost:3000`.

### Available npm Scripts

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `next dev` | Start local development server on port `3000` |
| `npm run build` | `next build` | Build production bundle and static pages |
| `npm run start` | `next start` | Serve production build locally |
| `npm run lint` | `eslint .` | Run Next.js Core Web Vitals & TypeScript ESLint rules |
| `npm run typecheck` | `next typegen && tsc --noEmit` | Generate Next.js route types and run strict TypeScript check |
| `npm run test` | `vitest run` | Run all Vitest unit tests once |
| `npm run test:watch` | `vitest` | Run Vitest in interactive watch mode |

---

## Environment Variables

**Manual calculator mode requires zero external credentials or `.env.local` file.** It runs completely locally using browser `localStorage`.

To enable database-backed leads, saved public reports, Resend email delivery, or gated `POST /api/intake` AI extraction (see `.env.example`):
1. **Create a Supabase project** at https://supabase.com/dashboard and apply all three migrations in order inside the SQL Editor (or via `supabase db push`):
   - `supabase/migrations/20261219000001_intake_security.sql` (rate limiting & `$5/day` atomic LLM budget ledger)
   - `supabase/migrations/20261220000001_leads.sql` (`lead_captures` RPC)
   - `supabase/migrations/20261220000002_reports.sql` (`saved_reports` RPCs)
2. **Copy `.env.example` to `.env.local`** and configure server-only variables:
   - `NEXT_PUBLIC_APP_URL` (`http://localhost:3000` locally, or your deployed Vercel origin)
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (never prefix with `NEXT_PUBLIC_`)
   - `INTAKE_IP_HASH_SECRET` (random secret, min `16` chars, e.g. `openssl rand -hex 32`)
   - `INTAKE_RATE_LIMIT_REQUESTS=5`, `INTAKE_RATE_LIMIT_WINDOW_SECONDS=60`
   - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `INTAKE_DAILY_BUDGET_USD=5` (hard-capped at `<= $5`)
   - Keep `INTAKE_ENABLED=false` in public environments unless a native Google Cloud Gemini spend cap is configured alongside the database budget ledger.
3. **Resend transactional email (live on Production with sandbox limits):**
   - Create an API key in Resend and set `RESEND_API_KEY` and `EMAIL_FROM` (server-only, never `NEXT_PUBLIC_`).
   - With Resend's default `onboarding@resend.dev` sender, Resend restricts delivery strictly to the Resend account owner's registered email address. To email any recipient address in production, verify a custom sending domain in Resend and update `EMAIL_FROM`—noting that `POST /api/reports/email` relies on per-IP rate limiting (`5 req / 60s`) and valid `shareSlug` checks without CAPTCHA or per-recipient caps.

---

## Architecture Overview

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full system diagram, data flow, server/client boundaries, and scaling design:
- `src/app/` — App Router routes (`/`, `/calculator`, `/robots.txt`, `/r/[slug]`, `/r/[slug]/opengraph-image`, and `/api/*` Route Handlers) and global styling
- `src/components/` — `layout/`, `landing/`, `calculator/`, and `ui/` components
- `src/data/` — Declarative, verified 21-model pricing catalog and task-tier placement matrix
- `src/lib/` — Pure catalog helpers (`pricing/`), deterministic baseline/recommendation/optimization engine (`engine/`), Zod schemas (`validation/`), versioned `localStorage` adapter (`storage/`), and formatting utilities (`utils/`)
- `src/types/` — Domain interfaces, optimization result DTOs, and `z.infer` workload types
- `tests/` — Vitest unit and integration tests for catalog integrity, workload validation, storage recovery, deterministic baseline/recommendations/strategies, and calculator/preview UI rendering

---

## Current Status & Known Limitations (Production Live — v1.0.0 Demo Released)

- **Public Production deployment (`cc158a5` live):** Live at `https://token-wise-llm-cost-optimizer.vercel.app` (`/` `200`, `/calculator` `200`, `/robots.txt` `200`, `/r/[slug]` `200`, dynamic `ImageResponse` OG cards `32,908` bytes, `POST /api/leads`, `POST /api/reports`, Resend email sandbox, and `POST /api/intake` intentionally disabled at `503 SERVICE_DISABLED`). Verified via GitHub Actions CI run [`50833585200`](https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/actions/runs/50833585200) and Vercel Production deployment `CqijFvSiAr88FbQTqpZGSYwXo4aD`.
- **Protected AI Preview verified:** Example A succeeded end-to-end on Vercel Auth-protected `preview/gemini-test` (`91de124`), transferring `$2,200` → `$1,402.50` (`36.3%` savings) without extra AI calls.
- **Public sharing privacy & search indexing:** `/r/[slug]` sets `robots: { index: false, follow: false }`, `/robots.txt` (`src/app/robots.ts`) disallows `/api/` (leaving `/r/` crawlable so search engines can observe `noindex`), and `SaveAndSharePanel` displays an explicit privacy warning. Automated checks block/replace email-address patterns and exclude raw prompts/IPs, **but cannot guarantee full PII removal** from user-entered titles or workload names.
- **Email relay / abuse limitation:** On Resend's unverified `onboarding@resend.dev` tier, email delivery is restricted to the Resend account owner's email. With a verified custom sending domain, `POST /api/reports/email` can send to arbitrary user-entered `toEmail` addresses gated by per-IP rate limiting (`5 req / 60s`), `ShareSlugSchema`, and bounded JSON reading—no CAPTCHA, email verification step, or per-recipient throttle exists yet.
- **Client-supplied lead estimates:** Unlike `POST /api/reports` (which recomputes snapshots deterministically on the server), `POST /api/leads` (`MeterlineCtaCard`) validates field types/bounds (`1..10` workloads, `>= 0` USD) but stores self-reported `workloadCount` and `estimatedMonthlySavingsUsd` without server-side cost-engine verification.
- **Verified QA & Lighthouse:** `126` passing Vitest tests (`14` files), `0` `npm audit` vulnerabilities, `0 px` overflow, and `0` console/hydration errors; deployed `a604fc9` mobile Lighthouse baseline scored **`89` Perf** (`/`) and **`82` Perf** (`/calculator`) with `100` A11y/BP, and live Production serves `GET /robots.txt` (`200`, `Disallow: /api/`).
- **Working Hours & Remaining Outside Scope:** Cumulative assignment working hours are finalized in [BUILD_LOG.md](BUILD_LOG.md) (**approximately `26` hours total** across `2026-12-17`–`2026-12-21`, including `6` confirmed hours on `2026-12-21`). Customer discovery interviews are **incomplete (`0/3` conducted — zero fabricated quotes or responses)** in [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md), and the temporary `origin/preview/gemini-test` branch / Preview deployments can be cleaned up safely without altering Production `INTAKE_ENABLED=false`.

---

## Decisions (Genuine Day 1 Trade-Offs)

1. **Package name `"tokenwise"` with preserved folder name:** Kept the user's workspace directory (`TokenWise-LLM Cost Optimizer`) untouched while naming the npm package `"tokenwise"` manually in `package.json`, avoiding `create-next-app` naming failures without moving files.
2. **Pinned TypeScript `^5.9.3` & ESLint `^9.39.5` over latest `7.x`/`10.x`:** Checking `eslint-config-next@16.5.3` peer dependencies showed `typescript <6.1.0` and `eslint >=9.0.0`, preventing `ERESOLVE` peer conflicts while staying on Next.js 16.5.3 and React 19.3.1.
3. **Explicit `null` + `FeatureSupportStatus` instead of `$0` defaults:** Missing, unsupported (DeepSeek Batch API, Groq Qwen caching), unverified (Mistral Small/Ministral cache reads), and future-effective (Gemini 4 `2027-01-12` cache write fee) prices are modeled as `null` rather than `0` so the future cost engine cannot silently award fake 100% discounts.
4. **Server Components by default, Client Components only at interactive leaves:** Landing page sections render as Server Components; `"use client"` is isolated to `Navbar`, `FaqSection`, `WorkloadCalculator`, and `WorkloadCard`.
5. **Hydration-safe versioned `localStorage` & `BigInt` review sums:** Client drafts hydrate via `queueMicrotask` after mount (avoiding React 19 `set-state-in-effect` cascades and SSR mismatches), invalid edits never overwrite the last valid saved draft, and aggregate token totals use `BigInt` because 10 maximum-size workloads exceed `Number.MAX_SAFE_INTEGER`.

---

## Screenshots (Day 2 Milestone 5 — Verified `2026-12-19`)

### Landing Page & Reproducible Engine Preview (Desktop & Mobile)
![TokenWise Landing Page — Desktop](docs/screenshots/m4-landing-desktop.png)
![TokenWise Reproducible Engine Preview — Desktop](docs/screenshots/m4-preview-desktop.png)
![TokenWise Landing Page — Mobile](docs/screenshots/m4-landing-mobile.png)

### Deterministic Savings Calculator & Breakdown (Desktop & Mobile)
![TokenWise Optimization Results — Desktop](docs/screenshots/m4-results-desktop.png)
![TokenWise Per-Workload Breakdown — Desktop](docs/screenshots/m4-workloads-desktop.png)
![TokenWise Optimization Results — Mobile](docs/screenshots/m4-results-mobile.png)

---

## Submission Links & Status Summary

- **Public GitHub Repository:** https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer (`main` branch, `14/14` required docs + [DEMO_SCRIPT.md](DEMO_SCRIPT.md))
- **Deployed Production URL (Vercel):** https://token-wise-llm-cost-optimizer.vercel.app (verified live `2026-12-21` on `cc158a5`; AI intake gated `503 SERVICE_DISABLED`)
- **Demo Video (GitHub Release v1.0.0):** https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/releases/tag/v1.0.0 (script in [DEMO_SCRIPT.md](DEMO_SCRIPT.md))
- **Latest Verified CI Run (`cc158a5`):** https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/actions/runs/50833585200
- **Customer Discovery Findings:** **Incomplete (`0/3` interviews conducted)** — no participants, metrics, or quotes were fabricated; interview script & outreach template are documented in [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md).
