# TokenWise — Development Log (`DEVLOG.md`)

Technical development journal recording actual commands, dependency decisions, technical issues, and verification outputs.

---

## 2026-12-17 — Day 1, Milestone 1: Project Initialization & Tooling

### Goal
Initialize the Next.js App Router repository with strict TypeScript, Tailwind CSS v4, ESLint, Vitest, `.gitignore`, `.env.example`, and Git on the `main` branch using package name `tokenwise` without renaming the `TokenWise-LLM Cost Optimizer` workspace folder.

### Environment Observed
- OS: Windows
- Node.js: `v22.16.0`
- npm: `10.9.2`
- Git: `2.49.0.windows.1` (global `init.defaultbranch=main`)
- GitHub CLI (`gh`): Not installed; no connected GitHub plugin account.

### Decisions & Rationale
1. **Manual `package.json` initialization (`"name": "tokenwise"`):**
   - `create-next-app` derives package names from the target directory name (`TokenWise-LLM Cost Optimizer`), which violates npm naming rules (spaces and uppercase). Writing `package.json` directly kept the workspace folder intact while setting `"name": "tokenwise"`.
2. **Dependency pinning based on peer dependency inspection:**
   - Querying npm showed `typescript@7.0.2` and `eslint@10.17.0` as latest, whereas `eslint-config-next@16.5.3` declares `peerDependencies: { eslint: ">=9.0.0", typescript: ">=4.8.4 <6.1.0" }` and depends on `typescript-eslint@^8.56.0`.
   - Pinned `typescript@^5.9.3` (resolved `5.9.3`), `eslint@^9.39.5` (resolved `9.39.5`), and `@types/node@^22.15.0` (resolved `22.20.8`, matching Node 22 LTS) to avoid `ERESOLVE` peer conflicts.
   - Verified `@hookform/resolvers@7.0.22` natively supports `zod: "^3.25.0 || ^4.0.0"` and `react-hook-form: "^7.55.0"`, so `zod@4.6.7` and `react-hook-form@7.93.0` work together without downgrading Zod to v3.
3. **ESLint flat config (`eslint.config.mjs`):**
   - Next.js 16 removes legacy `next lint`; `eslint-config-next@16.5.3` exports flat config arrays at `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`. Configured `npm run lint` as `eslint .`.
4. **Strict TypeScript (`tsconfig.json`):**
   - Enabled `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, and `noFallthroughCasesInSwitch: true`, with `@/*` mapped to `./src/*`.
5. **Schedule boundary clarification:**
   - Day 1 runs with zero external API credentials.
   - Cost calculation engine is planned for Day 2; natural-language LLM workload intake (`GEMINI_API_KEY`) is scheduled for **Day 3** (not Day 2), as reflected in `.env.example`.

### Actual Issues Encountered & Resolutions
1. **Offline sandbox blocked `npm view` / `npm install` (`ENOTFOUND registry.npmjs.org`):**
   - Resolved by running registry lookups and `npm install` outside the restricted network sandbox. Installed 392 packages (`0` vulnerabilities reported by `npm audit`).
2. **Vitest ESM config warning (`vitest.config.ts`):**
   - Initial `npm run test` logged a warning: `ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1)`.
   - Resolved by switching to `vitest.config.mts` using `fileURLToPath(import.meta.url)` so Vitest loads the configuration natively as ESM without forcing `"type": "module"` on `package.json`. Re-running `npm run test` eliminated the warning.
3. **`next/font/google` build failure in offline sandbox:**
   - `next build` in the offline sandbox failed to fetch `Inter` from `https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap`.
   - Verified `npm run build` outside the offline sandbox, where `next/font/google` fetched and self-hosted `Inter` cleanly (`✓ Generating static pages using 4 workers (3/3)`).
4. **PowerShell `Invoke-WebRequest` console buffer error (`0x5`):**
   - Probing `http://localhost:3000` in non-interactive PowerShell failed with `Access is denied 0x5 occurred while reading the console output buffer`.
   - Resolved by setting `$ProgressPreference = 'SilentlyContinue'` before calling `Invoke-WebRequest`, returning `HTTP 200 - Contains TokenWise: True`.

### Verification Executed (Milestone 1)
- `npm run lint` (`eslint .`): Passed (0 errors, 0 warnings).
- `npm run test` (`vitest run`): Passed (`tests/smoke.test.ts`, 1/1 test passed in 273ms).
- `npx next typegen` + `npm run typecheck` (`tsc --noEmit`): Passed (0 errors).
- `npm run build` (`next build`): Passed (Turbopack compiled in 1096ms; static routes `/` and `/_not-found`).
- Local server check (`npm run start` on `http://localhost:3000`): Returned `HTTP 200` with `TokenWise` rendered.

---

## 2026-12-17 — Day 1, Milestone 2: Official LLM Pricing & Model Tier Research

### Goal
Push Milestone 1 (`f6e2b5d`) to `origin/main`, research official LLM pricing and task-specific benchmark evidence across six providers as of `2026-12-17`, build a strongly typed pricing catalog without implementing the cost engine yet, write `PRICING_SOURCES.md` and `MODEL_TIERS.md`, and add catalog integrity tests.

### Actions & Decisions
1. **GitHub Sync (`f6e2b5d`):**
   - `git push -u origin main` failed inside the network-isolated sandbox (`Could not resolve host: github.com`), then succeeded outside the sandbox, syncing `f6e2b5d` on `main` and `origin/main`.
2. **Typed Pricing Catalog Design (`src/types/pricing.ts`, `src/data/pricing-catalog.ts`, `src/lib/pricing/catalog.ts`):**
   - Populated `21` calculation-ready models across `6` providers (`openai` 4, `anthropic` 3, `google` 4, `mistral` 5, `deepseek` 2, `groq` 3).
   - Represented missing/unsupported/unverified pricing explicitly via `FeatureSupportStatus` (`"supported" | "unsupported" | "unverified"`) and `null` values instead of `0`.
   - Modeled provider-specific nuances as structured `pricingConditions` rather than flattening them: OpenAI's `272K` whole-request cliff, Anthropic Haiku 5.5's `100K` prompt step-up, Google Gemini 4's `4,096`-token implicit cache floor + `2,050`-token trailing window + upcoming `2027-01-12` `1.25x` cache write billing, Mistral's `+10%` regional surcharge and promotional/list variance, DeepSeek's Peak vs. Off-Peak UTC windows (and lack of Batch API), and Groq's non-stacking Batch + caching policy.
3. **Strict Anti-Fabrication Gaps Handled:**
   - **DeepSeek:** Exposed only `2` active models (`deepseek-v4-pro`, `deepseek-flash`) and no Batch API (`batchSupport: "unsupported"`); documented the 2-tier limitation instead of inventing a third model or fake 50% batch discount.
   - **Anthropic `Claude Fable 5.2`:** Excluded from `PRICING_MODELS` because its exact API `modelId` was not verified in official model docs.
   - **Mistral Small 4 / Ministral 3 caching:** Marked `cacheSupport: "unverified"` (`null`) where Mistral's own rate table omitted cached prices, despite third-party tracker estimates.
   - **Groq `qwen/qwen3.8-27b`:** Marked caching `"unsupported"` and batch `"unverified"` based on Groq pricing/batch docs; Llama self-serve models excluded because Groq moved them to Enterprise/Contact Sales.
4. **Task-Specific Quality Tiers (`MODEL_TIERS.md`):**
   - Mapped models into `Frontier`, `Capable`, and `Economy` across all six workload task types (`chat`, `classification_extraction`, `summarisation`, `code_generation`, `rag_qa`, `agentic_multi_step`), distinguishing `Evidence-backed`, `Provisional`, and `Pending research` placements.

### Verification Executed (Milestone 2)
- `npm run lint` (`eslint .`): Passed (`0` errors, `0` warnings).
- `npm run typecheck` (`tsc --noEmit`): Passed (`0` errors).
- `npm run test` (`vitest run`): Passed (`2` test files, `6` tests passed in `946ms` — `tests/smoke.test.ts` + `tests/pricing-catalog.test.ts`).
- `npm run build` (`next build`): Passed (Turbopack compiled in `1494ms`; TypeScript finished in `4.9s`; prerendered static `/` and `/_not-found`).
- `git diff --check`: Passed (`0` whitespace/conflict errors).

### Pricing & Documentation Audit (2026-12-17)
- **Root docs & `.gitignore` check:** Verified `PRICING_SOURCES.md` and `MODEL_TIERS.md` exist at repository root and are tracked by Git (`git ls-files`); verified `.gitignore` excludes `node_modules`, `.next`, `.env`/`.env.local`, and `*.tsbuildinfo` (`git check-ignore -v`).
- **Two genuine pricing mistakes caught and corrected:**
  1. **Future-dated Gemini 4 cache-write billing (`2027-01-12`):** The initial catalog populated `cacheWrite.shortTtlPer1M` (`5.0`, `3.75`, `1.875`) on `gemini-4-carbon`, `gemini-4-neon`, and `gemini-4-hydrogen` even though today is `2026-12-17` and Google's cache-write charge does not take effect until `2027-01-12`. Reset `cacheWrite.shortTtlPer1M` to `null` and moved the scheduled rate exclusively to `pricingConditions` (`kind: "upcoming_change"`).
  2. **Stale third-party Groq GPT-OSS rates:** Initial research picked up `$0.15/$0.60` (`gpt-oss-120b`) and `$0.075/$0.30` (`gpt-oss-20b`) from secondary aggregators (`plugsky.com`, `paywithlocus.com`). Direct re-verification against `groq.com/pricing` showed current official rates are `$0.33` input / `$0.17` cached / `$0.71` output for `openai/gpt-oss-120b` and `$0.17` input / `$0.09` cached / `$0.36` output for `openai/gpt-oss-20b`. Updated `src/data/pricing-catalog.ts`, `PRICING_SOURCES.md`, `MODEL_TIERS.md`, and added regression assertions in `tests/pricing-catalog.test.ts`.

---

## 2026-12-17 — Day 1, Milestone 3: Responsive Landing Page & `LANDING_COPY.md`

### Goal
Build the 10-section fintech-inspired SaaS landing page (`/`), keeping static sections as Server Components and interactive navigation/FAQ as minimal Client Components, and document final landing copy in `LANDING_COPY.md`.

### Architecture & Design Decisions
1. **Server vs. Client Component boundary:**
   - Kept `src/app/page.tsx`, `Footer`, `Badge`, `HeroSection`, `IllustrativePreview`, `ProvidersSection`, `ProblemSection`, `HowItWorksSection`, `StrategiesSection`, `PrivacySection`, and `FinalCtaSection` as Server Components so zero unnecessary client JS ships for static sections.
   - Isolated `"use client"` strictly to `Navbar.tsx` (accessible mobile drawer toggle) and `FaqSection.tsx` (accessible `aria-expanded` / `aria-controls` accordion).
2. **Live catalog binding without hardcoded provider counts:**
   - `ProvidersSection` imports `PRICING_PROVIDERS` and `getModelsByProvider()` directly from `@/data/pricing-catalog` and `@/lib/pricing/catalog`, guaranteeing the displayed model counts (`4`, `3`, `4`, `5`, `2`, `3`) stay synchronized with the verified catalog.
3. **Anti-fabrication & roadmap honesty:**
   - `IllustrativePreview` is labelled `Illustrative Example Only — Not Verified Customer Results`, `ProvidersSection` explicitly disclaims partnerships/endorsements, and `HowItWorksSection` / `FaqSection` separate Day 1 capabilities from Day 2 cost engine, Day 3 AI intake, and Day 4+ saved/shared reports.
4. **Navigation note:**
   - Primary CTA and navbar button link to `/calculator`, which will be implemented in Milestone 4.

### Verification Executed (Milestone 3)
- `npm run lint` (`eslint .`): Passed (`0` errors, `0` warnings).
- `npm run typecheck` (`tsc --noEmit`): Passed (`0` errors).
- `npm run test` (`vitest run`): Passed (`2` test files, `7` tests passed in `1.61s`).
- `npm run build` (`next build`): Passed (Turbopack compiled in `5.5s`, TypeScript `14.6s`, prerendered `/` and `/_not-found`).
- Local HTTP probe (`npm run start` -> `http://localhost:3000`): Returned `HTTP 200` with hero headline, `/calculator` CTA link, illustrative disclaimer, all 6 providers, and FAQ questions verified.

## 2026-12-17 — Day 1, Milestone 4: Manual workload calculator

- The approved Milestone 3 push returned `Everything up-to-date`. A fresh fetch and remote ref query confirmed `origin/main` at `a834ccd8556c84726fdf099e75139202811b4dd4`. The remote commit tree contained `LANDING_COPY.md`, the landing route, and all eight landing components. The local and remote branches were 0 ahead and 0 behind before the Milestone 4 commit.
- `/calculator` uses the existing catalog for provider and model choices, with the first matching model selected when the provider changes. The Zod schema validates every workload, including pair membership and unique IDs across rows. Review renders the validated records and request and token volumes. Aggregate token counts use integer arithmetic because ten maximum-size workloads can exceed JavaScript's safe integer range.
- Input limits per draft are 1–10 workloads, 1–1,000,000,000 monthly requests per workload, and 0–2,000,000 whole tokens for each input/output field with at least one nonzero token field. Percentages accept decimals from 0–100. Names are optional and limited to 80 characters. Internal IDs are required, unique, and limited to 64 characters.
- The version 1 envelope at `tokenwise.workloads.v1` loads after hydration. Only valid edits replace the saved draft. Successful reset removes the stored draft and restores one starter row. Invalid or unsupported saved data shows a recovery notice. Blocked storage leaves editing and review usable in memory. Loading the example replaces the current draft.
- Landing buttons now open the calculator, its field guide, or its workload controls. Section navigation still makes the provider and methodology sections accessible from both pages.

### Verification

- Lint, standalone TypeScript check, Vitest (21 tests in 4 files), production build, and working-tree and staged whitespace checks passed. Next.js prerendered both `/` and `/calculator`.
- Production Chrome at 1440 × 1000 and mobile emulation at 390 × 844 followed all six visible calculator links per viewport. It exercised all six provider filters, add/remove, example loading, field error focus, Enter-to-review, edits after review, reload, and reset. The example review showed 2,250,000 monthly requests across two workloads.
- Browser checks recovered from malformed JSON and allowed editing and review when the LocalStorage getter threw. The final production run reported zero console errors and no horizontal overflow on either page at 320, 390, 768, or 1440 CSS pixels. Full-page screenshots captured both pages and the example review at desktop and mobile sizes.

---

## 2026-12-17 — Day 1, Milestone 5: Testing, CI & Complete Day 1 Documentation

### Goal
Push Milestone 4 (`28b47b9`) to `origin/main`, finalize GitHub Actions CI (`.github/workflows/ci.yml`), organize the six browser screenshots (`docs/screenshots/*.webp`), complete all 14 required root Markdown documents, run final Day 1 verification (`lint`, `typecheck`, `test`, `build`, `npm audit`, `git diff --check`), and prepare the draft Day 1 `BUILD_LOG.md` entry for user confirmation.

### Actions & Decisions
1. **Remote Sync (`28b47b9`):**
   - Verified `main` and `origin/main` synchronized at `28b47b95dea478c20f6aee1b93356df647853bfe`.
2. **GitHub Actions CI (`.github/workflows/ci.yml` & `package.json`):**
   - Updated `package.json` `typecheck` script to `next typegen && tsc --noEmit` so CI passes on a clean checkout where `.next/types` has not been built yet.
   - Configured `.github/workflows/ci.yml` on `push` (`main`) and `pull_request` using `actions/checkout@v7` (`persist-credentials: false`), `actions/setup-node@v7` (`node-version: "22"`, `cache: npm`), `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` with zero external secrets required.
3. **Screenshots & Documentation Audit:**
   - Verified all six `.webp` screenshots in `docs/screenshots/` (`91 KB–363 KB`) render cleanly and contain zero credentials or personal information; linked them in `README.md`.
   - Completed `README.md`, `ARCHITECTURE.md` (with Mermaid diagram separating Day 1 implemented components from Day 2–5 planned components), `TESTS.md`, `BUILD_LOG.md` (draft awaiting user time/reflection confirmation), `PROMPTS.md`, `GTM.md`, `UNIT_ECONOMICS.md`, `CUSTOMER_CONVERSATIONS.md` (8-question discovery template, zero fabricated interviews), and `METRICS.md`.
   - Kept `AGENTS.md` (generated by Next.js 16) in the repository per Next.js 16 guidance and retained `start-tokenwise.bat` for one-click Windows local dev launch.

### Final Day 1 Verification Executed
- `npm run lint` (`eslint .`): Passed (`0` errors, `0` warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`): Passed (`0` errors).
- `npm test` (`vitest run`): Passed (`4` test files, `21` tests passed in `6.69s`).
- `npm run build` (`next build`): Passed (Turbopack compiled in `6.6s`, TypeScript `12.6s`, prerendered `/`, `/_not-found`, and `/calculator`).
- `npm audit`: Passed (`found 0 vulnerabilities`).
- `git diff --check`: Passed (`0` whitespace/conflict errors).
- **Lighthouse mobile check:** Not executed locally (`lighthouse` CLI is not installed on the machine; formal mobile Lighthouse audit remains pending deployment / Lighthouse run).

### Post-Push CI Fix, Screenshot Refresh & Mobile Lighthouse Audit (2026-12-17)
1. **GitHub Actions CI failure diagnosed and fixed (`run 50022993655`):**
   - Pushing `6655658` triggered CI `verify` (`ubuntu-latest`, Node `22`), which failed at `Run npm ci` with `EUSAGE`: `package-lock.json` was missing nested `ajv@6.15.0` / `fast-uri@3.1.9` / `json-schema-traverse@0.4.1` / `require-from-string@2.0.2` alongside `ajv@8.20.0`.
   - Re-ran `npm install` (adding the 6 missing lockfile entries) and verified `npm ci --dry-run` exited with code `0`.
2. **Summary token card responsive typography fix (`src/components/calculator/WorkloadSummaryReview.tsx`):**
   - Separated the `BigInt` numeric totals (`text-lg sm:text-xl tabular-nums`) from their unit labels (`requests / month`, `tokens`) and added `min-w-0` so 10-digit totals (`4,025,000,000`) stay on a single line across desktop and mobile viewports.
   - Recaptured clean production `docs/screenshots/review-desktop.webp` (`1440px`, `scrollWidth: 1425`) and `docs/screenshots/review-mobile.webp` (`390px`, `scrollWidth: 390`) showing `Validated workloads (2)`.
3. **Mobile Lighthouse Audit (`12.8.2` against production `next start`):**
   - `/`: Performance `82`, Accessibility `100`, Best Practices `100`, SEO `100` (`FCP 0.9s`, `LCP 2.7s`, `TBT 560ms`, `CLS 0`).
   - `/calculator`: Performance `83`, Accessibility `100`, Best Practices `100`, SEO `100` (`FCP 0.9s`, `LCP 2.7s`, `TBT 520ms`, `CLS 0.04`).
   - Note: Lighthouse reported a slower local host CPU warning affecting emulated mobile TBT; deployed Vercel mobile re-audit remains scheduled for later verification against the `>= 85` Performance target.

### Day 1 Closeout (2026-12-17)
- Author confirmed approximately 3 hours of total Day 1 work (planning, AI-assisted development, reviewing, debugging, and testing) and finalized `BUILD_LOG.md`.
- Day 1 closed cleanly on `main`; Day 2 remains unstarted awaiting explicit user approval.

### Browser Extension Hydration Fix (2026-12-17)
- **Cause:** Browser testing with the Grammarly extension installed injected `data-new-gr-c-s-check-loaded` and `data-gr-ext-installed` onto `<body>` before React hydration, triggering a Next.js dev hydration mismatch overlay at `src/app/layout.tsx:24`.
- **Fix:** Added `suppressHydrationWarning` to `<body>` in `src/app/layout.tsx` (scoped strictly to `<body>` attributes so child hydration mismatches inside application components remain checked).

---

## 2026-12-18 — Day 2, Milestone 1: Pricing Re-Audit & Deterministic Baseline Cost Engine

### Pre-Milestone Hydration Verification (`dc83f84`)
- Inspected `git show dc83f84`: confirmed `suppressHydrationWarning` applies solely to `<body suppressHydrationWarning ...>` in `src/app/layout.tsx`, leaving child component hydration mismatches checked.
- Tested `/` and `/calculator` in a clean headless Chrome profile (`--disable-extensions` with fresh temporary user data dir): `body` had only `class="min-h-screen antialiased"` and `0` console/runtime errors or warnings, confirming the earlier warning was genuinely caused by Grammarly injecting `data-new-gr-c-s-check-loaded` and `data-gr-ext-installed`.
- Pushed `dc83f84` to `origin/main` and verified GitHub Actions CI run `50321962885` completed `success`.

### Pricing Re-Verification Audit (`2026-12-18`)
Re-verified all `21` models across all `6` providers against official provider documentation (`openai.com`, `claude.com`/`anthropic.com`, `ai.google.dev`/`deepmind.google`, `mistral.ai`/`docs.mistral.ai`, `api-docs.deepseek.com`, `groq.com`):
1. **Google Gemini context & output limits updated:**
   - Official Google / DeepMind docs confirmed `gemini-4-carbon`, `gemini-4-neon`, and `gemini-4-hydrogen` have a **`1,048,576`** unified input+output context window and **`65,536`** synchronous max output tokens (expandable up to `1,048,576` via background long decode), and `gemini-3.5-flash-lite` has **`64,000`** max output tokens (previously `null`).
   - Preserved Gemini 4's `2027-01-12` `1.25x` cache-write effective date as **inactive** on `2026-12-18` (`shortTtlPer1M: null`).
2. **Threshold & context rules confirmed:**
   - OpenAI GPT-6 `272,000` input token cliff and Anthropic Haiku 5.5 `100,000` prompt token cliff both apply to **all tokens in the entire request** when exceeded, not only tokens above the threshold.
   - `ministral-3b-latest` (`ministral-3b-2512`) `262,144` (`256K`) context window confirmed via `docs.mistral.ai`; Mistral `maxOutputTokens` kept `null` (`unverified`).
3. **Verification dates updated:** Updated `verifiedAt` to `2026-12-18` across all `21` re-verified entries in `src/data/pricing-catalog.ts`, `PRICING_SOURCES.md`, and `MODEL_TIERS.md`.

### Baseline Cost Engine Implementation (`src/types/engine.ts`, `src/lib/engine/`)
- **`src/lib/engine/precision.ts`:** Implemented decimal-safe `BigInt` monetary arithmetic scaled to **pico-USD (`1 USD = 10^12 picoUsd`)** so `tokens * microUsdPer1M` performs zero division and zero intermediate rounding loss, preserving sub-cent micro-dollar precision and safe totals above `Number.MAX_SAFE_INTEGER`. Added `serializeWorkloadBaseline` / `serializePortfolioBaseline` for JSON-safe API/DB DTOs.
- **`src/lib/engine/limits.ts`:** Implemented combined `avgInputTokens + avgOutputTokens <= contextWindowTokens` validation, `maxOutputTokens` enforcement (recording explicit disclosures when `null`), and whole-request long-context threshold resolution.
- **`src/lib/engine/baseline.ts`:** Implemented `calculateWorkloadBaseline` and `calculatePortfolioBaseline` with strict Zod input rejection (never mutating invalid inputs), zero optimization math, and explicit estimate disclosures.


### Milestone 2 — Task-Aware Model Recommendations & Quality Constraints
- Verified Milestone 1 commit (`eac3a01`) push to `origin/main` and confirmed GitHub Actions CI passed all jobs before beginning Milestone 2.
- Audited `MODEL_TIERS.md` against `EXAMPLE_WORKLOADS` and added Frontier baseline placements (`claude-opus-5-5`, `gemini-4-carbon`, `gpt-6.3-astra`) to `classification_extraction` so every task category supports Frontier preservation (`must_stay_frontier`).
- Created `src/types/recommendation.ts` defining typed quality placements, `RecommendationAlternative` (distinguishing `"verified"` vs `"provisional"` `recommendationConfidence` and explicit `outputLimitVerified`), `WorkloadRecommendationResult`, `PortfolioRecommendationResult`, and JSON-safe `Serialized*` DTOs.
- Created `src/data/model-tiers.ts` encoding the verified `MODEL_TASK_PLACEMENTS` matrix directly from `MODEL_TIERS.md` (`2026-12-18`), preserving `pending_research` statuses for `ministral-3b-latest` (`classification_extraction`) and `qwen/qwen3.8-27b` (`agentic_multi_step`) so they are excluded and surfaced in `rejectedCandidateSummary`.
- Created `src/lib/engine/recommendations.ts` implementing `recommendWorkloadModels`, `recommendPortfolioModels`, `serializeWorkloadRecommendation`, `serializePortfolioRecommendations`, and `computeSavingsPercentage`:
  - Filters strictly by task tier requirement (`must_stay_frontier` -> Frontier only, `good_enough` -> Capable+, `cheapest_that_works` -> Economy+), verified GA calculation-ready pricing, combined context window (`avgInputTokens + avgOutputTokens <= contextWindowTokens`), and `maxOutputTokens`.
  - Re-runs `calculateWorkloadBaseline` for each candidate so model-specific long-context pricing cliffs (e.g., Anthropic Haiku 5.5 `> 100K` vs OpenAI `> 272K`) drive exact `BigInt` `picoUsd` ranking rather than flat list rates.
  - Ranks strictly cheaper candidates deterministically by: (1) lowest `estimatedMonthlyCostPicoUsd`, (2) `"verified"` confidence over `"provisional"`, (3) `evidence_backed` over `provisional`, (4) higher task tier, (5) `providerId`, (6) `modelId`.
  - Caps output at top 3 alternatives (explaining when `< 3` exist), retains current model when none are strictly cheaper, and flags `qualityMismatchWarning` if the current model fails the user's requested quality tier.
- Added `11` comprehensive test cases (`43` total tests) in `tests/model-recommendations.test.ts` covering all 6 task types, all 3 quality tiers, context/output limits, `null` max-output warnings, long-context cliff flips, tie-breaking, quality mismatch warnings, zero-cost percentage safety, and JSON DTO serialization.

### Recommendation Confidence Safeguard Fix
- Reviewed how `"provisional"` recommendations (`evidenceStatus === "provisional"` or unverified `maxOutputTokens === null`) affected the primary recommended plan in commit `89ae65d`.
- Updated `src/types/recommendation.ts` and `src/lib/engine/recommendations.ts` so `recommendedModel` only auto-applies `"verified"` candidates (`recommendationConfidence === "verified"`), while preserving provisional models in `alternatives` and reporting their additional upside separately via `bestProvisionalAlternative`, `provisionalAdditionalMonthlySavingsPicoUsd`, and `totalProvisionalAdditionalMonthlySavingsPicoUsd`.
- Added regression tests (`tests/model-recommendations.test.ts` #12 and #13, total `45` tests) confirming primary retention when only provisional options are cheaper and enforcing `1:1` parity between `MODEL_TIERS.md` and `src/data/model-tiers.ts`.

### Milestone 3 — Five Deterministic Optimization Strategies Without Double Counting
- Created [`src/types/optimization.ts`](src/types/optimization.ts) and five independent strategy modules under `src/lib/engine/strategies/`: `downgrade.ts`, `caching.ts`, `batch.ts`, `routing.ts`, and `committed-capacity.ts`.
- Implemented the full optimization pipeline in [`src/lib/engine/optimization.ts`](src/lib/engine/optimization.ts) (`optimizeWorkload`, `optimizePortfolio`, `serializeWorkloadOptimization`, `serializePortfolioOptimization`):
  - Evaluates mutually exclusive model allocation plans (`retain_current`, verified `model_downgrade`, competing `multi_tier_routing` with `40%` default easy split disabled under `must_stay_frontier`) across post-discount costs so non-greedy savings wins (e.g., retaining `claude-sonnet-5-5` with caching when downgrade target `gemini-4-hydrogen`'s `4,096`-token cache floor cannot activate).
  - Enforces minimum prefix floors, `64`-token Mistral block rounding, separate `cacheHitRatePercent` (`80%` default), paid TTL cache writes, explicit Gemini 3.5 Flash-Lite `$1.00/1M/hr` storage (guarding against negative net savings), pre-`2027-01-12` Gemini 4 implicit rules, DeepSeek off-peak UTC conservative `50%` scheduling share (`batch_processing` rejected), and Groq/Mistral non-stacking segment partitioning.
  - Keeps Meterline's hypothetical `20%` flat committed-capacity discount strictly separate and non-stacking.
  - Reconciles telescoping strategy savings sums (`downgrade + routing + caching + batch + offPeak === baseline - optimized`) and request splits (`BigInt`) to exact pico-USD precision.
- Added `10` comprehensive optimization and invariant tests (`tests/optimization-engine.test.ts`, bringing suite total to `55` passing tests across `7` files).

### Milestone 3 Final Audit Fix
- Identified during Step 1 audit that [`evaluateModelDowngradeCandidates`](src/lib/engine/strategies/downgrade.ts) previously inspected only candidates whose *uncached* baseline was strictly below the current model, which could miss verified candidates that become cheaper only after prompt caching or Batch API discounts (e.g., `gpt-6-luna` -> `claude-haiku-5-5` on `800`-token prefixes due to Haiku's `512` vs `1,024` cache floor, or `deepseek-v4-pro` -> `gemini-4-hydrogen` at `100%` Batch API).
- Expanded `evaluateModelDowngradeCandidates` (when `repeatedPrefixPercent > 0` or `batchEligiblePercent > 0`) to include all verified GA task-eligible candidates meeting `qualityRequirement`, and updated [`optimizeWorkload`](src/lib/engine/optimization.ts) incremental attribution so lateral/discount-unlock switches attribute `$0` to `model_downgrade` and keep all telescoping savings strictly non-negative.
- Added regression tests #11 and #12 to `tests/optimization-engine.test.ts` (bringing suite total to `57` tests across `7` files), covering post-discount candidate unlocks, option validation, assumption labels, and recursive zero-`BigInt` DTO checks.

### Milestone 4 — Calculator Integration & Reproducible Landing Preview
- Enhanced [`formatPicoUsdForDisplay`](src/lib/engine/precision.ts) so non-zero micro-dollar costs `< $0.000001` display `"< $0.000001"` rather than rounding to `$0.00`.
- Created [`src/lib/engine/calculator-runner.ts`](src/lib/engine/calculator-runner.ts) providing `CalculatorAssumptionsSchema`, `DEFAULT_CALCULATOR_ASSUMPTIONS`, and `runCalculatorAnalysis` as a single deterministic bridge between validated form state and the baseline + optimization engines.
- Built [`src/components/calculator/OptimizationResultsPanel.tsx`](src/components/calculator/OptimizationResultsPanel.tsx) and [`src/components/calculator/WorkloadResultCard.tsx`](src/components/calculator/WorkloadResultCard.tsx) covering: 4 primary metric cards, reconciled 5-strategy breakdown, per-workload breakdown with quality mismatch alerts and up to 3 `Verified` vs `Provisional` alternatives, expandable editable Advanced Assumptions (suspending stale totals on invalid input), and a separate illustrative `20%` Meterline committed-capacity benchmark.
- Wired [`WorkloadCalculator.tsx`](src/components/calculator/WorkloadCalculator.tsx) and [`WorkloadSummaryReview.tsx`](src/components/calculator/WorkloadSummaryReview.tsx) for the full workflow (`Validate -> Review -> Calculate savings -> Results -> Edit & recalculate`), ensuring any workload edit immediately clears `analysisResult` and shows a stale-notice banner.
- Replaced hardcoded hypothetical landing preview figures in [`IllustrativePreview.tsx`](src/components/landing/IllustrativePreview.tsx) with live server-rendered output from `optimizeWorkload(EXAMPLE_WORKLOADS[0])` and updated stale "upcoming Day 2" copy across `HeroSection.tsx`, `HowItWorksSection.tsx`, `FaqSection.tsx`, `PrivacySection.tsx`, `FinalCtaSection.tsx`, and `LANDING_COPY.md`.
- Added `6` Milestone 4 integration & SSR component-rendering tests in [`tests/calculator-integration.test.tsx`](tests/calculator-integration.test.tsx) (`63` total passing tests across `8` test files).
- **Browser check note:** Delegated live Chrome DevTools inspection on `http://localhost:3000` (`/` and `/calculator`); Chrome DevTools MCP failed to connect because Chrome remote debugging (`DevToolsActivePort`) was not active in the user environment. Logged transparently for Milestone 5/live confirmation rather than fabricating browser checks.

---

## 2026-12-19 — Verification & Closeout Activities (Accounted Separately; Hours Pending Day 3 Closeout)

- Milestone 4 GitHub push (`e46c625`) and CI verification (run `50470140939`: `success`).
- Isolated headless Chrome and Playwright verification across desktop (`1280x800`) and mobile (`375x812`) viewports.
- Desktop and mobile screenshot capture (`6` updated PNGs in `docs/screenshots/m4-*.png`).
- Responsive KPI card overflow fixes (`@container`, `@md:grid-cols-2`, `@5xl:grid-cols-4`, `min-w-0 wrap-anywhere`) and strategy grid refinement.
- Removal of unintended literal backticks in `IllustrativePreview.tsx`.
- Lighthouse process troubleshooting and bounded retries (`180s` limit per attempt).
- Final regression testing, reaching `64` passing tests across `8` test files.
- Day 2 documentation closeout (`README.md`, `TESTS.md`, `DEVLOG.md`, `RETRO.md`, `BUILD_LOG.md` finalized with `5 hours` for `2026-12-18`).

### Milestone 5 — Detailed Headless Chrome, UI Fixes & Lighthouse Notes (`2026-12-19`)
- Verified Milestone 4 commit (`e46c625`) push to `origin/main` and confirmed GitHub Actions CI run `50470140939` passed (`success`).
- Ran isolated headless Chrome (`playwright-core` in external scratch directory, zero repo `package.json` additions) across desktop (`1280x800`) and mobile (`375x812`) viewports against production `next start`.
- Visually inspected screenshots and caught two genuine polish bugs:
  1. At `1280px` inside `lg:col-span-8`, `xl:grid-cols-4` squeezed KPI cards to `~155px`, causing `$39,800.00` and `$373,683.58` to overflow card borders. Fixed using Tailwind v4 `@container` (`@md:grid-cols-2 @5xl:grid-cols-4`), `min-w-0 wrap-anywhere`, responsive typography (`text-lg sm:text-xl`), and a `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` strategy breakdown grid in `OptimizationResultsPanel.tsx` plus `min-w-0 wrap-anywhere` in `WorkloadResultCard.tsx`.
  2. Rendered literal markdown backticks around `example-support-triage` in `IllustrativePreview.tsx`. Replaced with styled `<code>` element and scanned all `src/components/**/*.tsx` files to verify no other stray backticks exist.
- Added regression test #7 in [`tests/calculator-integration.test.tsx`](tests/calculator-integration.test.tsx) (`64` total tests across `8` files), rebuilt production, re-verified all interactive flows (persistence, `80% -> 95%` assumptions, `150%` pause/reset, edit invalidation + stale banner, `0 px` page & `-17 px` KPI card clearance, `0` console/hydration errors), and saved `6` fresh screenshots into `docs/screenshots/`.
- Preserved actual mobile Lighthouse JSON audits (local Windows headless Chrome):
  - Pre-fix `/` (`lh-home.json`): Perf `79`, A11y `100`, BP `100`, SEO `100` (`FCP 1.1 s`, `LCP 1.7 s`, `TBT 910 ms`, `CLS 0`).
  - Post-fix `/` (`lh-home-v2.json`): Perf `83`, A11y `100`, BP `100`, SEO `100` (`FCP 0.9 s`, `LCP 2.7 s`, `TBT 530 ms`, `CLS 0`).
  - Post-fix `/calculator` (`lh-calc-v2.json`): Perf `84`, A11y `100`, BP `100`, SEO `100` (`FCP 0.8 s`, `LCP 2.5 s`, `TBT 520 ms`, `CLS 0.019`).
  - Deferred Performance `85+` tuning to Day 5 deployed Vercel mobile verification (since local Windows CPU TBT accounted for the 1–2 point gap).

### Day 3 Milestone 1 — Gemini Structured Extraction Foundation (`2026-12-19`)
- Installed official `@google/genai@3.12.0` (`0 vulnerabilities`).
- Verified SDK declarations directly in `node_modules/@google/genai/dist/genai.d.ts`:
  - `HttpRetryOptions.attempts` defaults to **`5`** — explicitly set `retryOptions: { attempts: 1 }` to disable automatic retries.
  - `ThinkingLevel` enum (`ThinkingLevel.MINIMAL`) + `includeThoughts: false` for `gemini-3.5-flash-lite`.
  - `responseJsonSchema` accepts Zod v4 `z.toJSONSchema()` (stripped `$schema`).
  - `usageMetadata.totalTokenCount` already covers `promptTokenCount + candidatesTokenCount + thoughtsTokenCount`.
- Researched official `countTokens` API (free, counts system instructions + user text + `responseJsonSchema`) so Milestone 4 can atomically reserve exact input tokens + hard `maxOutputTokens` cap (`4,096`) instead of relying on an unverified `8,000`-token static guess.
- Updated `.env.example` with server-only intake vars (`GEMINI_API_KEY`, `GEMINI_MODEL`, `INTAKE_TIMEOUT_MS`, `INTAKE_MAX_INPUT_CHARS`, `INTAKE_MAX_OUTPUT_TOKENS`, `INTAKE_RATE_LIMIT_*`, `INTAKE_DAILY_BUDGET_USD`).
- Created `src/types/intake.ts`, `src/lib/ai/{errors,config,intake-schema,intake-prompt,gemini-client,intake-service}.ts`, and disabled `src/app/api/intake/route.ts` (returns controlled HTTP `503` `SERVICE_DISABLED` without invoking Gemini until Milestone 4 security controls ship).
- Added `9` mocked unit tests in `tests/intake-gemini.test.ts` (**`73` total tests across `9` files**). No live Gemini API calls were made during automated tests.

### Day 3 Milestone 2 — Prompt Hardening, Deterministic Normalization & Safeguards (`2026-12-19`)
- Audited Milestone 1 commit (`14f6022`), pushed to `origin/main`, and confirmed GitHub Actions CI run `50482035132` succeeded across all steps (`npm ci`, `lint`, `typecheck`, `test`, `build`).
- Created `src/lib/ai/intake-normalization.ts` supporting unambiguous quantity shorthands, daily (`30-day`) and weekly (`52/12`) conversions with explicit assumptions, exact/case-insensitive/alias catalog resolution without fuzzy guessing, and strict `convertDraftToWorkload` boundary into canonical `WorkloadSchema`.
- Hardened `src/lib/ai/intake-schema.ts` with `.superRefine` checks enforcing provenance consistency, non-null guards on missing fields, safe finite integer checks, and catalog provider/model validation while preserving valid incomplete drafts for review.
- Refined `src/lib/ai/intake-prompt.ts` to forbid defaulting `qualityRequirement`/`repeatedPrefixPercent`/`batchEligiblePercent`, explain daily/weekly conversions, and isolate untrusted text inside `<workload_description>` tags.
- Added `tests/intake-validation.test.ts` covering normalization, resolution, provenance, injection-containment, and conversion scenarios (`81` passing tests across `10` files).

### Day 3 Milestone 2 — Final Audit & Fixes (`2026-12-19`)
- **Restored overwritten history:** Audit against `14f6022` caught that commit `66640f3` accidentally replaced `DEVLOG.md` and `RETRO.md` instead of appending. Restored exact Day 1, Day 2, and Day 3 Milestone 1 history from `14f6022` and appended Milestone 2 entries cleanly.
- **Connected normalization to live extraction pipeline:** Added `normalizeDecodedIntakePayload` in `src/lib/ai/intake-normalization.ts` and wired it directly into `src/lib/ai/intake-service.ts` prior to strict Zod validation so exact case-insensitive IDs and allowlisted aliases resolve canonically without masking provenance conflicts or unknown fields.
- **Hardened provenance invariants (`src/lib/ai/intake-schema.ts`):** Added duplicate checks inside `suppliedFields`/`inferredFields`/`missingFields`, added `inferred` vs `missing` overlap detection, required every `null` field to appear in `missingFields`, and required every non-`null` field to appear in `suppliedFields` or `inferredFields`.
- **Hardened numeric parsing (`src/lib/ai/intake-normalization.ts`):** Split `parsePercentage` and `parseRequestCount` (with `kind` parameter on `parseQuantityShorthand`) to eliminate cross-kind confusion, validated strict thousands comma grouping (`/^\d{1,3}(?:,\d{3})+$/`), added pre-multiplication overflow guards in `convertTimeBasedVolumeToMonthly`, and documented `Math.round` rounding for fractional monthly estimates.
- **Clarified delimiter boundary (`src/lib/ai/intake-prompt.ts`):** Documented that XML-style `<workload_description>` delimiters are a structural hint only, not a security boundary; separation of `systemInstruction` from `contents` and strict Zod validation enforce containment.
- **Added regression tests:** Expanded `tests/intake-validation.test.ts` and updated `tests/intake-gemini.test.ts` mock provenance (`"modelId"` in `suppliedFields`), verifying `buildGeminiIntakeJsonSchema()` succeeds after all Zod refinements. `POST /api/intake` remains disabled (`503`).

### Day 3 Milestone 3 — Natural-Language Intake UI & Manual Fallback (`2026-12-19`)
- Pushed Milestone 2 (`66640f3`) and audit-fix commit (`6654417`) to `origin/main`; GitHub Actions CI run `50484771530` succeeded.
- Created client-safe adapter `src/lib/ai/intake-client.ts` (zero server-only SDK imports, `4,000`-char client validation, `3` illustrative catalog-backed examples, `AbortSignal` cancellation, friendly error mapping for `503`/`MISSING_CONFIG`/`400`/`413`/`429`/budget/`504`/network/`502`).
- Created modular UI components under `src/components/calculator/`: `WorkloadInputMode.tsx` (accessible `Manual entry` / `Describe with AI` tabs preserving state across switches), `IntakeErrorNotice.tsx`, `NaturalLanguageIntake.tsx` (privacy/availability notices, counter, duplicate-submit & stale-response guards, manual fallback), and `ExtractedWorkloadReview.tsx` (editable drafts with `Supplied`/`Inferred`/`Missing`/`Needs confirmation`/`Unsupported model` icon+text badges, `convertDraftToWorkload` boundary, context/output warnings, `max-10` append/replace confirmation).
- Integrated seamlessly into `WorkloadCalculator.tsx` (raw natural-language descriptions stay in React session state only, never persisted to `localStorage`; manual entry remains default).
- Added `8` tests in `tests/intake-ui.test.tsx` (`90` passing tests across `11` files).
- Verified via isolated headless Chrome (`playwright-core` against local `next start`): desktop (`1280x800`) and mobile (`375x812`), `0 px` horizontal overflow, `0` page errors, `0` hydration warnings, real disabled `POST /api/intake` (`HTTP 503`) fallback, and Playwright-mocked review fixture. Saved `4` screenshots under `docs/screenshots/d3-ai-*.png`.
- Visual inspection caught minor vertical label alignment shift on the `Avg input tokens` / `Avg output tokens` 2-column sub-grid inside `ExtractedWorkloadReview.tsx`; fixed with `items-end`. `POST /api/intake` remains disabled (`503`) until Milestone 4.

### Day 3 Milestone 4 — Persistent Rate Limiting & Hard $5 Daily Budget (`2026-12-19`)
- Audited Milestone 3 (`fe9fd6f`), extracted `src/lib/ai/intake-workflow.ts` (`mergeExtractedWorkloads`, `createIntakeRequestTracker`), added behavioral unit tests (`80c44e5`, `92` passing tests), pushed to `origin/main`, and verified GitHub Actions CI run `50487531222` succeeded.
- Installed official `@supabase/supabase-js` (`0` vulnerabilities) and updated `.env.example` with server-only Supabase/HMAC/gate variables (`INTAKE_ENABLED=false`, `INTAKE_DAILY_BUDGET_USD=5`).
- Created [`supabase/migrations/20261219000001_intake_security.sql`](supabase/migrations/20261219000001_intake_security.sql) (`intake_rate_limits`, `llm_daily_budget`, `llm_usage_events`, RLS enabled, `BIGINT pico_usd`, and 3 `SECURITY DEFINER` RPCs restricted to `service_role`).
- Created modular server-only security guards under `src/lib/security/`: `config.ts`, `client-ip.ts`, `billing-bounds.ts`, `body-reader.ts`, `security-store.ts`, and `intake-guard.ts`.
- Wired `src/app/api/intake/route.ts` to `handleSecureIntakeRequest` while keeping `INTAKE_ENABLED` defaulting to `false` (`HTTP 503 SERVICE_DISABLED`) until Supabase credentials, migration execution, live `countTokens` verification, and real PostgreSQL concurrency tests are completed.
- Updated `src/types/intake.ts` and `src/lib/ai/intake-client.ts` to surface `RATE_LIMITED` (with `Retry-After`), `BUDGET_EXCEEDED`, `BUDGET_HALTED`, and `SECURITY_UNAVAILABLE` cleanly without auto-retrying paid requests.
- Added `9` unit tests in `tests/intake-security.test.ts` (bringing suite to `101` passing tests across `12` files using the explicitly labeled in-memory test double). Real PostgreSQL concurrency tests remain pending until a Supabase dev project is configured.

### Day 3 Milestone 4 — Security Audit Fixes & Local Config Check (`2026-12-19`)
- Verified exact installed SDK version `@supabase/supabase-js@2.120.1`, confirmed `.env.local` does not exist yet (zero secrets stored locally), confirmed `.gitignore:26` excludes `.env.local`, and confirmed `.env.local` has never been committed.
- **Global persistent safety halt (`supabase/migrations/20261219000001_intake_security.sql`):** Added single-row `public.llm_budget_guard` (`global_halted`, `halt_reason`, `halted_at`, RLS enabled, `service_role` only) so billing overruns persist across UTC day rollover until manually cleared. Moved duplicate `request_id` check after `FOR UPDATE` row lock with `unique_violation` handling.
- **Trusted IP hardening (`src/lib/security/client-ip.ts`, `config.ts`):** Switched to strict `node:net isIP()` validation and gated `cf-connecting-ip` behind `TRUST_CLOUDFLARE_HEADERS=true` (default `false`) so untrusted headers cannot spoof rate-limit buckets on Vercel.
- **Verified billing bounds & exact token counting (`src/lib/ai/gemini-client.ts`, `src/lib/security/billing-bounds.ts`, `intake-guard.ts`):** Added `countInputTokens` calling `@google/genai` `ai.models.countTokens` (with `COUNT_TOKENS_SCHEMA_SAFETY_MARGIN = 512` for structured schema framing), added `getVerifiedIntakeModelPricing()` rejecting unsupported model overrides, and configured `intake-guard.ts` to fail closed if `countInputTokens` is unavailable in production.
- Expanded `tests/intake-security.test.ts` (`102` passing tests across `12` files). Real PostgreSQL concurrency verification and live Gemini smoke tests remain pending user `.env.local` setup and SQL migration execution.

### Day 3 Milestone 4 — Live Supabase Migration Check & Disposable PostgreSQL 16 Concurrency Verification (`2026-12-20`)
- Verified local `.env.local` configuration (git-ignored, `INTAKE_ENABLED=false`, zero secrets printed) and confirmed commit `f2b3f3d` (`114` passing Vitest tests across `12` files).
- After the user applied `supabase/migrations/20261219000001_intake_security.sql` in the TokenWise Supabase SQL Editor, ran zero-write PostgREST verification probes confirming all `4` tables enforce `REVOKE ALL` (`HTTP 403 / 42501` even for `service_role`), unauthenticated RPC calls fail (`HTTP 401`), and all `3` RPCs reject invalid inputs cleanly (`HTTP 400 / P0001`).
- Created reproducible zero-dependency integration test script [`scripts/verify-postgres-security.mjs`](scripts/verify-postgres-security.mjs) and ran it against a disposable local `postgres:16-alpine` container (`tokenwise-pg-test`, bound strictly to `127.0.0.1:54339`, removed immediately afterward).
- All **`11/11` real PostgreSQL integration & concurrency checks passed** (Supabase-compatible roles, exact migration apply, RLS, `anon`/`authenticated`/`service_role` denials, `10`-way concurrent rate limiting, expired bucket cleanup, `8`-way concurrent reservations near `$5.00`, `6`-way concurrent duplicate `request_id` race, idempotent settlement + exact `pico_usd` reconciliation, pre-midnight UTC rollover + persistent global overrun halt, and fail-closed RPC validation).
- Caught and fixed two minor script assertion quirks during test authoring (`psql -q` to suppress `SET` output tag, and PostgreSQL boolean `::text` casting `'true'` rather than `'t'`).
- Live Supabase spending records were never modified, `INTAKE_ENABLED` remains `false`, and no paid Gemini calls were made.

### Day 3 Milestone 5 — Billing Docs, Capped Live Gemini Smoke Tests & Closeout (`2026-12-20`)
- Verified official Gemini billing documentation: `maxOutputTokens` (`4,096`) bounds the combined pool of visible output + thinking tokens (`$2.50/1M`), traditional Google Cloud billing alerts are informational only, and native spend cap budgets exist for the Gemini API.
- Executed `3` approved live `gemini-3.5-flash-lite` smoke tests (`ThinkingLevel.MINIMAL`, `includeThoughts: false`, zero retries, synthetic prompts only, isolated local accounting, `INTAKE_ENABLED=false`). Pre-flight `countTokens` worst-case total was `$0.0325536` (`< $0.05` cap); **actual total spend was `$0.0037829`** (`thoughtsTokenCount: 0` on all 3 calls, `promptTokenCount = countTokens + 1` on all 3 calls).
- Verified `/calculator` E2E in isolated headless Chrome (`verify-m5.mjs`): real disabled `HTTP 503` fallback, `leaksRawPrompt: false` in `localStorage`, `0 px` desktop/mobile overflow, `0` page/hydration errors, and captured [`docs/screenshots/d3-ai-review-live-replay.png`](docs/screenshots/d3-ai-review-live-replay.png) showing the recorded replay of live Scenario 3.
- Updated `README.md`, `PROMPTS.md`, `TESTS.md`, `DEVLOG.md`, `RETRO.md`, and drafted `BUILD_LOG.md` separating `2026-12-19` and `2026-12-20` with working hours pending user confirmation.
- **Milestone 5 Closure Audit (`2026-12-20`):** Confirmed `BUILD_LOG.md` hours (`2026-12-19`: `7 hours`; `2026-12-20`: `5 hours so far`, provisional; combined `12 hours`). Explained the exact `+1` token delta in scratch `countTokens` vs `generateContent` (`contents: [systemInstruction, userPrompt]` lacked `role: "user"` and `responseJsonSchema`, whereas production `gemini-client.ts` sends the full REST `generateContentRequest`). Confirmed the earlier failed `countTokens` call threw synchronously in client code before network transmission, and noted `$0.003783` is computed from `usageMetadata` rather than a verified account invoice.

### Day 4 Milestone 6 — Savings Visualizations, Meterline CTA & Lead Capture (`2026-12-20`)
- Pushed Milestone 5 closure commits (`0816c50`, `d99ed95`) to `origin/main` and verified GitHub Actions CI run `50600919674` succeeded.
- Installed `recharts` (`+35` packages, `0 vulnerabilities`).
- Created pure chart adapter `src/lib/engine/chart-data.ts` and responsive component `src/components/calculator/SavingsCharts.tsx` (current vs. optimized spend per workload + reconciled incremental strategy savings, with zero-savings fallback).
- Created `src/lib/validation/lead.ts`, `supabase/migrations/20261220000001_leads.sql`, `src/lib/security/lead-store.ts`, `src/app/api/leads/route.ts`, and `src/components/calculator/MeterlineCtaCard.tsx` with bounded body streaming (`8 KiB`), persistent per-IP rate limiting, explicit consent checkbox, and fail-closed `503` handling.
- Caught a subtle signature mismatch in `tests/milestone6-charts-leads.test.tsx`: `f2b3f3d` updated `extractTrustedClientIp(headers, onVercel)` to require `env.VERCEL === "1"`. Passed `env.VERCEL === "1"` in `lead-store.ts` and updated the unit test (`118` passing tests across `13` files).
- Verified in isolated headless Chrome (`verify-m6.mjs`): `4` rendered Recharts SVGs, `0 px` desktop/mobile overflow, `0` console/page/hydration errors, and captured `d4-charts-cta-desktop.png` and `d4-charts-cta-mobile.png`. `INTAKE_ENABLED` remains `false`; `20261220000001_leads.sql` has not been applied to live Supabase yet.

### Day 4 Milestone 7 — Saved Reports, Public Sharing, Email & OG Previews (`2026-12-20`)
- Pushed Milestone 6 (`d4fc4a8`) to `origin/main` and confirmed GitHub Actions CI run `50604548806` succeeded.
- Audited `20261220000001_leads.sql` (no `DROP`/`TRUNCATE`/`DELETE`, RLS deny-all, `SECURITY DEFINER` with `set search_path = ''`, compatible with `consume_intake_rate_limit`); automatic backup & live SQL execution remain pending manual run in Supabase Dashboard SQL Editor.
- Implemented Milestone 7 across focused local commits (not pushed yet):
  - `f7ce43f` — `supabase/migrations/20261220000002_reports.sql`, `src/lib/validation/report.ts`, `src/lib/security/report-store.ts`.
  - `da7b423` — `src/app/api/reports/route.ts`, `src/app/api/reports/[slug]/route.ts`, `src/lib/email/resend-client.ts`, `src/app/api/reports/email/route.ts`.
  - `53bac70` — `src/app/r/[slug]/page.tsx`, `src/app/r/[slug]/opengraph-image.tsx`, `src/components/calculator/SaveAndSharePanel.tsx`, `.env.example`, and `OptimizationResultsPanel.tsx`.
- Added `tests/milestone7-reports-email.test.tsx` (`122` passing tests across `14` files). Full `lint`, `typecheck`, `test`, and production `build` passed cleanly.
- Verified `/api/reports/bad` (`400`), dynamic OG image (`200 image/png`), and `SaveAndSharePanel` desktop layout (`verify-m7.mjs`, `0 px` overflow, `0` page/hydration errors, screenshot `d4-share-panel-desktop.png`).
- `20261220000001_leads.sql` and `20261220000002_reports.sql` are not yet applied to live Supabase; `RESEND_API_KEY` / `EMAIL_FROM` are not yet configured locally; `INTAKE_ENABLED` remains `false`; `$0.00` spent on Milestone 7.
- **Milestone 7 Pre-Push Security Audit Fix (`2026-12-20`):**
  - Eliminated client-side financial spoofing by updating `POST /api/reports` (`SaveReportRequestSchema`, `handleSaveReportRequest`, `SaveAndSharePanel`) to accept canonical `workloads` + `assumptions` and recompute `PublicReportSnapshot` deterministically on the server via `runCalculatorAnalysis`.
  - Added `containsEmailAddress()` guards rejecting email PII in public report titles (`SaveReportRequestSchema`), public workload labels (`PublicReportWorkloadSchema`), and scrubbing workload names containing emails inside `buildPublicReportSnapshot`.
  - Sanitized CR/LF newlines in plain-text email titles (`resend-client.ts`).
  - Updated `tests/milestone7-reports-email.test.tsx` (`122` passing tests across `14` files) and updated `BUILD_LOG.md` Day 4 provisional summary (~20 hours total so far).

### Day 5 Milestone 8 (2026-12-20 Prep/Verification Logged Accurately Under Actual Date)
- Applied `20261220000001_leads.sql` and `20261220000002_reports.sql` in Supabase SQL Editor and verified RLS (`rowsecurity = true`), `HTTP 403 / 42501` direct table denials, `HTTP 401` unauthenticated denials, `record_lead_capture` (`m8-verify-test@tokenwise-test.example`), and `save_public_report` / `get_public_report_by_slug` isolation.
- Deployed `af664f1` to Vercel (`https://token-wise-llm-cost-optimizer.vercel.app`) and verified public access (`/` `200`, `/calculator` `200`), disabled Gemini (`503 SERVICE_DISABLED`), lead validation/persistence (`400`/`201`), server-computed saved reports & anti-spoofing/PII rejections (`400`/`201`), public `/r/tkV2zDXIqrY_CcgETR-AHJxy` (`200`), dynamic OG PNG (`200`, `32,908` bytes), and persistent rate limiting (`429 Retry-After: 1`).
- Configured Resend on Vercel and verified 1 authorized live email test to the Resend account owner's registered email (`HTTP 200`, Resend message ID `01a292e5-a61d-7d97-881a-2bbc8cad9b26`, confirmed inbox delivery + live report link `200`). Documented Resend sandbox recipient restriction (`onboarding@resend.dev` restricts delivery to the Resend account owner's email unless a custom domain is verified).
- Audited live Gemini production code (`intake-guard.ts`, `billing-bounds.ts`, `gemini-client.ts`): confirmed server-only keys, bounded `16 KiB` body, `4,000`-char input limit, `VERCEL === "1"` IP trust, `5 req / 60s` rate limit, `$0.3248128` worst-case per-request reservation against `$5.00/day` UTC cap + persistent overrun halt, AND identified the safety lock in `intake-guard.ts` (`const llmClient = deps.llmClient;`) which blocked live providers even when `INTAKE_ENABLED=true`.
- **Option A Stage 1 (`2026-12-20`):** Wired `deps.llmClient ?? createGeminiIntakeClient(intakeConfig)` inside `src/lib/security/intake-guard.ts` while keeping `INTAKE_ENABLED=false` locally and on Vercel until push/live-test approval. Updated `tests/intake-security.test.ts` to verify default client wiring, fail-closed `503` when `:countTokens` fails, and `$0.3248128` exact pre-request budget reservation (`324,812,800,000` pico-USD) without calling live Gemini. Scrubbed personal email references from public documentation.

### Day 5 — Preview `PROVIDER_ERROR` Investigation & Targeted Gemini Fixes (`2026-12-21`)
- Diagnosed protected Preview deployment routing (`preview/gemini-test` vs `main`), verified Vercel Auth protection (`302`/`401`) on Preview alongside Production `503 SERVICE_DISABLED`, and shipped minimal UI fixes (`a41ffcd`) separating `503` error codes in `formatIntakeErrorMessage` (`MISSING_CONFIG`, `INVALID_CONFIG`, `SERVICE_DISABLED`, `SECURITY_UNAVAILABLE`, `PROVIDER_ERROR`) and neutralizing the hardcoded availability notice in `NaturalLanguageIntake.tsx`.
- After Supabase confirmed one `retained` event (`reserved_pico_usd = actual_pico_usd = 324812800000` for `gemini-3.5-flash-lite`), compared `gemini-client.ts` / `intake-schema.ts` against the working `3/3` Milestone 5 smoke test:
  - Ruled out `15_000ms` generation timeout (timeouts return `504 TIMEOUT`, not `503 PROVIDER_ERROR`).
  - Identified `buildGeminiIntakeJsonSchema()` (`z.toJSONSchema()` emitting `11` `anyOf` unions + large `minimum`/`maximum` bounds + `minItems`/`maxItems` + `minLength`/`maxLength`) as a suspected cause of `generateContent` rejecting the request (`503 PROVIDER_ERROR`) while `:countTokens` succeeded (exact upstream HTTP status was not captured before sanitized error logging was added).
  - Replaced `buildGeminiIntakeJsonSchema()` with the flat smoke-test-proven JSON Schema (`type: ["...", "null"]`, zero `anyOf`/range/length bounds) while retaining full post-generation Zod validation, aligned `systemInstruction`/`contents`/`generationConfig` (without `candidateCount: 1`) identically across `:countTokens` and `generateContent`, and added strictly sanitized `{ stage, model, errorName, upstreamStatus, upstreamCode }` server logging (`extractSafeUpstreamErrorInfo`). Production `INTAKE_ENABLED` remains `false`.

### Day 5 — Milestone 8 Closure (`2026-12-21`)
- Pushed `91de124` to `origin/main` and `origin/preview/gemini-test`; GitHub Actions CI run [`50768071273`](https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/actions/runs/50768071273) and both Vercel deployments (`6jAxJjx9QyZSS6rAafuMyApaQSK1`, `5zT2iU2zL7oSA8oA6cYgnzyWBxQ4`) succeeded. Verified Vercel Auth protection (`302`/`401`) on `https://token-wise-llm-cost-opt-git-7db41e-fawazahmed165-4957s-projects.vercel.app` and `503 SERVICE_DISABLED` on Production `https://token-wise-llm-cost-optimizer.vercel.app/api/intake`.
- **Verified controlled live Preview extraction (`91de124`, Example A):**
  - `POST /api/intake` returned `HTTP 200` (`3.29s` Vercel execution duration), extracting `1` workload marked `Ready`.
  - Supabase budget ledger verification: reservation `324,812,800,000` pico-USD settled to `actual_pico_usd = 933,600,000` pico-USD (`$0.0009336` usage-metadata cost estimate — not a reconciled Google Cloud invoice; individual token counts not separately recorded). Combined with the prior pre-fix `retained` attempt (`324,812,800,000` pico-USD), daily `settled_pico_usd` totals `325,746,400,000` pico-USD (`$0.3257464`), outstanding reservation is `0`, and `halted = false`.
  - Draft transfer into `/calculator` and deterministic calculation succeeded without a second AI call: monthly cost `$2,200` → `$1,402.50`, estimated savings `$797.50` (`36.3%`), with charts and recommendations rendered cleanly.
- Production `INTAKE_ENABLED` remains `false` (`503 SERVICE_DISABLED`).
- **Prepared Milestone 9 Final QA Checklist:**
  1. Fix duplicate rounded chart-axis tick labels in `SavingsCharts.tsx`.
  2. Optimize mobile Lighthouse Performance (`>= 85` target across `/` and `/calculator`, preserving `100` A11y / Best Practices / SEO; Day 2 baseline `83`/`84`).
  3. Verify deployed Production desktop & mobile E2E (`/`, `/calculator`, `/r/[slug]`, dynamic OG image, `0 px` overflow, `0` console/hydration errors).
  4. Resolve temporary `preview/gemini-test` branch cleanup and confirm Production `INTAKE_ENABLED` posture.
  5. Complete 14-document traceability audit, record confirmed Day 4–5 working hours in `BUILD_LOG.md`, and run final CI (`lint`, `typecheck`, `test`, `build`, `npm audit`, `git diff --check`).

### Day 5 — Milestone 9 Final QA & Optimization (`2026-12-21`)
- Pushed `62eff35` to `origin/main`; GitHub Actions CI run [`50790400846`](https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/actions/runs/50790400846) and Vercel Production deployment [`9hcH3c6Uk2KjtbmQU8c3oY39Y7Wu`](https://vercel.com/fawazahmed165-4957s-projects/token-wise-llm-cost-optimizer/9hcH3c6Uk2KjtbmQU8c3oY39Y7Wu) succeeded.
- **Chart axis tick fix (`chart-data.ts`, `SavingsCharts.tsx`):** Replaced naive `toFixed(0)` `$k` rounding with `computeUsdAxisTicks` + `formatUsdAxisTick`, eliminating duplicate rounded currency labels (including repeated `$2k` ticks on Example A `$2,200`, `$2M`, and sub-dollar axes). Added `tests/milestone6-charts-leads.test.tsx` regression coverage (`5` tests total, `125` Vitest tests overall).
- **Mobile Lighthouse optimization & verification:**
  - Pre-optimization live Production (`62eff35`) mobile Lighthouse scored `/` `71` Performance (`1,450 ms` TBT, `193 KiB` unused JS) and `/calculator` `68` Performance (`2,280 ms` TBT, `170 KiB` unused JS), caused primarily by Next.js prefetching `/calculator`'s `772 KiB` client chunk (including `recharts` + `zod`) onto `/` and eagerly hydrating charts/results/AI review before user interaction.
  - Added `next/dynamic(..., { ssr: false })` lazy loading for `SavingsCharts` inside `OptimizationResultsPanel.tsx`, lazy loading for `OptimizationResultsPanel` and `ExtractedWorkloadReview` inside `WorkloadCalculator.tsx`, and `prefetch={false}` on `/calculator` `<Link>` CTAs across `Navbar`, `HeroSection`, `IllustrativePreview`, `FinalCtaSection`, and `Footer`.
  - Post-optimization mobile Lighthouse against local `next start` achieved **`/` `88` Performance / `100` A11y / `100` BP / `100` SEO (`FCP 1.0 s`, `LCP 2.7 s`, `TBT 380 ms`, `CLS 0`)** and **`/calculator` `93` Performance / `100` A11y / `100` BP / `100` SEO (`FCP 0.9 s`, `LCP 3.0 s`, `TBT 130 ms`, `CLS 0.019`)** — note deployed Vercel Edge re-audit awaits pushing Milestone 9 commits.
- **UI, copy, security & 14-doc audit:**
  - Updated stale `"Day 3"` / `"Day 4+"` phrasing in `PrivacySection.tsx`, `FaqSection.tsx`, and `LANDING_COPY.md`; verified Playwright desktop/mobile (`0 px` overflow, `0` console/page/hydration errors, verified Example A chart ticks `$0`, `$600`, `$1.2k`, `$1.8k`, `$2.4k`, screenshot `docs/screenshots/m9-charts-fixed.png`), live Production endpoints (`/` `200`, `/calculator` `200`, `/r/tkV2zDXIqrY_CcgETR-AHJxy` `200`, OG PNG `200` `32,908` bytes, `POST /api/intake` `503 SERVICE_DISABLED`), zero tracked secrets, and `npm audit` (`0` vulnerabilities).
  - Kept `CUSTOMER_CONVERSATIONS.md` interviews and `BUILD_LOG.md` Dec 21 hours provisional/unfabricated.

### Day 5 → Day 6 Transition — Live Production Re-Verification & Day 6 Launch Docs (`2026-12-21`)
- Pushed `ff28fa8..a604fc9` to `origin/main`; GitHub Actions CI run [`50799133738`](https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/actions/runs/50799133738) and Vercel Production deployment [`9cMm5zQRoNZK4ncynsCuDDzYH3w7`](https://vercel.com/fawazahmed165-4957s-projects/token-wise-llm-cost-optimizer/9cMm5zQRoNZK4ncynsCuDDzYH3w7) succeeded.
- **Verified live Production (`https://token-wise-llm-cost-optimizer.vercel.app`):**
  - Routes: `/` (`200`), `/calculator` (`200`), `/r/tkV2zDXIqrY_CcgETR-AHJxy` (`200`), `/r/tkV2zDXIqrY_CcgETR-AHJxy/opengraph-image` (`200`, `image/png`, `32,908` bytes), `/api/reports/bad` (`400`), `POST /api/intake` (`503 SERVICE_DISABLED`).
  - Playwright on live Production: `0 px` overflow (desktop `/` & `/calculator`, mobile `/r/tkV2zDXIqrY_CcgETR-AHJxy`), `0` console/page/hydration errors, and verified live Y-axis ticks `["$0", "$600", "$1.2k", "$1.8k", "$2.4k"]` and `["$0", "$150", "$300", "$450", "$600"]`.
  - Mobile Lighthouse on live Production (`a604fc9`):
    - `/` scored **`89` Performance** (`FCP 1.0 s`, `LCP 2.2 s`, `TBT 400 ms`, `CLS 0`), `100` Accessibility, `100` Best Practices, `91` SEO (`robots-txt` invalid because no `robots.txt` file exists).
    - `/calculator` scored **`82` Performance** (`FCP 1.0 s`, `LCP 1.4 s`, `TBT 730 ms` client hydration, `CLS 0.021`), `100` Accessibility, `100` Best Practices, `100` SEO.
- **Completed Day 6 planning & script deliverables (without fabricating interviews, traction, or revenue):**
  - [GTM.md](GTM.md) (`505` prose words), [UNIT_ECONOMICS.md](UNIT_ECONOMICS.md) (`498` prose words, separating observed `$0.003783`/`$0.0009336` usage estimates from `1,000`/`10,000` projections), [METRICS.md](METRICS.md) (`373` prose words), [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md) (pre-interview outreach & probe checklist; `0` interviews fabricated), and [DEMO_SCRIPT.md](DEMO_SCRIPT.md).

### Final Polish — `robots.txt`, Perf Pass, Secret & Pricing Audits (`2026-12-21`)
- Pushed `2a0a152` to `origin/main`; GitHub Actions CI run [`50801339695`](https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/actions/runs/50801339695) and Vercel Production deployment [`BHKA6rvdWUvnSWdnAXP18DkimCLp`](https://vercel.com/fawazahmed165-4957s-projects/token-wise-llm-cost-optimizer/BHKA6rvdWUvnSWdnAXP18DkimCLp) succeeded.
- Added [src/app/robots.ts](src/app/robots.ts) (`allow: ["/", "/calculator"]`, `disallow: ["/api/", "/r/"]`) with unit coverage in `tests/smoke.test.ts` (`126` tests total), and lazy-loaded `IntakeExtractionPayloadSchema` inside `src/lib/ai/intake-client.ts` to keep `intake-schema.ts`/`intake-normalization.ts` out of `/calculator`'s initial JS parse.
- Verified local `next start` `/robots.txt` (`HTTP 200`) and mobile Lighthouse (`/`: `85` Perf, `100` A11y, `100` BP, `100` SEO; `/calculator`: `78` Perf [`LCP 3.2 s`, `TBT 620 ms`, `CLS 0`], `100` A11y, `100` BP, `100` SEO — local TBT/LCP varies across runs vs earlier local `93` and live `a604fc9` Production `82`). Post-push live Production Lighthouse re-check awaits push approval.
- Audited all commits (`git log --all -p`) and `HEAD`: `0` tracked `.env` secret files, `0` matched API key/JWT tokens across history, `0` personal email occurrences in `HEAD` or file diffs, and `21/21` `pricing-catalog.ts` model IDs verified present in `PRICING_SOURCES.md`.
- Safe Preview cleanup steps documented (awaiting user approval before deleting `preview/gemini-test` or old Preview deployments `5zT2iU2zL7oSA8oA6cYgnzyWBxQ4` / `kwe8md99v`). Keep Dec 21 working hours provisional (`5 hours so far`) and Production `INTAKE_ENABLED=false`.

### Post-Audit Fixes — Relative Links, Sharing Privacy, `.gitignore`, and `robots.txt` (`2026-12-21`)
- Fixed `file:///` links across repository markdown docs to working repository-relative paths, tightened `.gitignore` (`.env.*` with `!.env.example`, `.vercel`), added `noindex, nofollow` metadata on `/r/[slug]` plus explicit public sharing privacy notices, and documented `POST /api/reports/email` relay/abuse bounds and client-supplied `POST /api/leads` estimates (`024f5dc`, `b825fda`).
- Updated [src/app/robots.ts](src/app/robots.ts) to remove `/r/` from `Disallow` (keeping `Disallow: /api/`) so crawlers can fetch `/r/[slug]` and honor `noindex, nofollow` metadata, updating [tests/smoke.test.ts](tests/smoke.test.ts), [README.md](README.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [TESTS.md](TESTS.md) accordingly.

### Landing Fix & Demo Video Release `v1.0.0` (`2026-12-21`)
- Updated Step 03 in [src/components/landing/HowItWorksSection.tsx](src/components/landing/HowItWorksSection.tsx) from `"Planned (Day 4)"` to `"Available today"` (`6934791`); verified GitHub Actions CI run [`50818801829`](https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/actions/runs/50818801829), Vercel Production deployment `9zyZBZhgMYZbnVfF8gCPfDLmQNnT`, and live `/` (`hasPlannedDay4: false`).
- Recorded completion of the TokenWise demo video published in GitHub Release `v1.0.0` (`https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/releases/tag/v1.0.0`), added the demo link prominently to [README.md](README.md), and updated stale milestone/deployment status notes across [README.md](README.md), [ARCHITECTURE.md](ARCHITECTURE.md), [BUILD_LOG.md](BUILD_LOG.md), and [DEVLOG.md](DEVLOG.md) while keeping `INTAKE_ENABLED=false` on Production, interviews unfabricated, and December 21 hours provisional (`5 hours so far`).

### Final Submission Preparation (`2026-12-21`)
- Pushed `cc158a5` and verified GitHub Actions CI [`50833585200`](https://github.com/fawaz165/TokenWise-LLM-Cost-Optimizer/actions/runs/50833585200), Vercel Production deployment `CqijFvSiAr88FbQTqpZGSYwXo4aD`, public GitHub repository visibility (`fawaz165/TokenWise-LLM-Cost-Optimizer`, `private: false`), Release `v1.0.0` (`HTTP 200`), and Production `POST /api/intake` (`HTTP 503 SERVICE_DISABLED`).
- Verified all `14` required submission docs (`README.md`, `ARCHITECTURE.md`, `DEVLOG.md`, `BUILD_LOG.md`, `RETRO.md`, `TESTS.md`, `PRICING_SOURCES.md`, `MODEL_TIERS.md`, `PROMPTS.md`, `GTM.md`, `UNIT_ECONOMICS.md`, `CUSTOMER_CONVERSATIONS.md`, `LANDING_COPY.md`, `METRICS.md`) plus [DEMO_SCRIPT.md](DEMO_SCRIPT.md), with `0` `file:///` links and `0` broken local paths.
- Honestly documented that customer discovery interviews remain incomplete (`0/3` conducted in [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md)) with zero fabricated responses, kept December 21 hours provisional (`5 hours so far`) awaiting final user confirmation, and prepared step-by-step Preview cleanup guidance for `origin/preview/gemini-test`.

### Final Submission Closeout (`2026-12-21`)
- Confirmed final December 21 working hours as `6` hours (cumulative approximately `26` hours across December 17–21: `~3h + 5h + 7h + 5h + 6h`), finalizing [BUILD_LOG.md](BUILD_LOG.md) and [README.md](README.md) while keeping [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md) honestly incomplete (`0/3` interviews) and Production `INTAKE_ENABLED=false`.

### Documentation Reconciliation & Final Retrospective Closeout (`2026-12-21`)
- Completed all five structured retrospective answers (`150–400` words each) in [RETRO.md](RETRO.md) using genuine `DEVLOG.md` evidence and disclosing `0/3` interviews honestly.
- Reconciled [TESTS.md](TESTS.md) (`9` tests in `tests/intake-validation.test.ts` summing to `126` across `14` Vitest files; finalized Milestone 9 Production Lighthouse notes) and [METRICS.md](METRICS.md) (`126 / 126` tests); corrected [UNIT_ECONOMICS.md](UNIT_ECONOMICS.md) Resend free-tier math (`>10%` of `30,000/mo` at `1,000/day`, `>1%` of `300,000/mo` at `10,000/day`) and removed unsupported invoice/uptime guarantees; corrected [DEMO_SCRIPT.md](DEMO_SCRIPT.md) Example A breakdown (`$550.00` model downgrade + `$247.50` batching = `$797.50`, `$0.00` caching); and refreshed remaining stale statuses in [README.md](README.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [PROMPTS.md](PROMPTS.md).
