# TokenWise — Project Retrospective (`RETRO.md`)

> **Status:** Initial Day 1 outline + live engineering evidence log.
> **Final assignment requirement:** Complete five structured retrospective answers of **150–400 words each** at the end of Day 6, grounded in actual experiences recorded throughout the build.

---

## Planned Final Retrospective Questions (150–400 Words Each)

1. **What worked well in the architecture and engineering workflow?** *(Pending Day 6 completion)*
2. **Which technical or product assumption proved wrong, and how did you adapt?** *(Pending Day 6 completion)*
3. **How did you use AI assistance effectively, where did it make mistakes, and how did you verify/correct its output?** *(Ongoing evidence logged below; final synthesis pending Day 6)*
4. **What would you change if rebuilding TokenWise from scratch with the same six-day constraint?** *(Pending Day 6 completion)*
5. **What did customer discovery and real usage teach you about the product?** *(Pending customer interviews and Day 6 completion)*

---

## Genuine AI-Assisted Development Evidence Log

### Day 1 — Milestone 1 (2026-12-17)

- **Workflow & boundary discipline:** Inspected the empty workspace (`d:\TokenWise-LLM Cost Optimizer`), Node.js `v22.16.0`, npm `10.9.2`, and Git `2.49.0` before writing any files, and split Day 1 into five verifiable milestones rather than generating the entire app in one pass.
- **Technical correction caught during Milestone 1 planning:**
  - *Initial mistake:* An early milestone summary and `.env.example` draft referenced LLM natural-language extraction as a "Day 2" feature.
  - *Correction:* Corrected the roadmap reference so Day 2 focuses on the deterministic cost/recommendation engine and **Day 3** owns the natural-language LLM intake boundary (`GEMINI_API_KEY` documented as Day 3 in `.env.example` and `DEVLOG.md`).
- **Dependency & tooling decisions verified against real outputs:**
  - Avoided blindly installing `latest` unpinned packages by checking `eslint-config-next@16.5.3` peer dependencies first; discovered `typescript@7.0.2` fell outside `>=4.8.4 <6.1.0` and pinned `typescript@^5.9.3` alongside `eslint@^9.39.5`.
  - Caught and fixed a Vitest CJS/ESM config loader warning (`vitest.config.ts` -> `vitest.config.mts`) after reading the actual `vitest run` output.
  - Verified `npm run build` in an environment able to reach `fonts.googleapis.com` after `next/font/google` failed in the network-isolated sandbox, and documented the exact constraint in `DEVLOG.md` rather than masking it.

### Day 1 — Milestone 2 (2026-12-17)

- **Preventing cross-provider assumption bugs:**
  - *Risk caught:* A naive pricing table often assumes every provider offers a 50% Batch API that stacks with prompt caching and shares uniform context rules.
  - *Correction from live research:* Verified that DeepSeek has **no Batch API** (using Off-Peak UTC windows instead), Groq's Batch and caching discounts **do not stack**, OpenAI enforces a **whole-request** `272K` cliff, Anthropic Haiku 5.5 steps up `5x` above `100K`, and Gemini 4 removes the `>200K` cliff while adding a `2,050`-token trailing multi-turn cache window.
- **Resolving conflicting search snippets instead of guessing:**
  - *Mistake/ambiguity encountered:* Early OpenAI search results showed `$0.10` vs. `$0.20` for `gpt-6.2-sol` cached input, and Mistral third-party summaries listed `$0.015` / `$0.01` for Small 4 / Ministral caching while Mistral's own rate summary omitted them.
  - *Correction:* Ran targeted follow-up searches to confirm OpenAI's `$0.10/1M` cached read (`$2.50/1M` 30m cache write) for `gpt-6.2-sol`, and left Mistral Small 4 / Ministral caching as `unverified` (`null`) rather than trusting unconfirmed third-party values. Also excluded `Claude Fable 5.2` from the executable catalog because its exact API `modelId` could not be verified.
- **Post-Milestone 2 Official Source Audit (2026-12-17):**
  - *Mistake 1 (Premature effective date):* Recorded Google Gemini 4's scheduled `2027-01-12` `1.25x` cache-write fee as an active `cacheWrite.shortTtlPer1M` number on `2026-12-17`. *Correction:* Set active `shortTtlPer1M` to `null` until `2027-01-12` and kept the upcoming change strictly inside `pricingConditions`, enforced by a unit test.
  - *Mistake 2 (Aggregator drift):* Accepted third-party pricing aggregator numbers for Groq GPT-OSS models (`$0.15/$0.60` and `$0.075/$0.30`) instead of cross-checking `groq.com/pricing` directly, which lists `$0.33/$0.71` (`$0.17` cached) for `openai/gpt-oss-120b` and `$0.17/$0.36` (`$0.09` cached) for `openai/gpt-oss-20b`. *Correction:* Updated all catalog, source, and quality-tier files and added unit test assertions.

### Day 1 — Milestone 3 (2026-12-17)

- **JSX escaping carry-over mistake caught before build:**
  - *Mistake:* After writing `\$` escapes for Markdown math/KaTeX protection in `PRICING_SOURCES.md` and `MODEL_TIERS.md`, the same `\$11,600` / `` `2026-12-17` `` formatting carried over into `IllustrativePreview.tsx` and `Footer.tsx` JSX text, which would have rendered literal backslashes and backticks in the UI.
  - *Correction:* Removed backslash escapes in `IllustrativePreview.tsx` and backticks in `Footer.tsx` during code review prior to verification.
- **Startup timing flake in local verification script:**
  - A fixed `Start-Sleep -Seconds 3` probe against `npm run start` failed once when Next.js took slightly longer than 3 seconds to bind port `3000`; replaced with a bounded 15-second readiness retry loop that reliably verified `HTTP 200` and rendered HTML assertions.

### Day 1 — Milestone 4 (2026-12-17)

- Reviewing the calculator draft exposed a persistence flaw. Reset cleared the key and then the autosave effect could write the default row back. The updated component waits for client hydration and saves only after an edit. The storage regression test checks that an invalid write attempt preserves the previous valid draft.
- The draft also kept the review summary visible while editable data changed. The submitted values now drive the display, and the next edit dismisses the summary. Checking the maximum inputs also exposed that aggregate token volumes can exceed JavaScript's safe integer range, so the review sums those quantities with `BigInt`.
- Vitest's forked workers and the Next.js development worker failed to spawn inside the Windows sandbox with `EPERM`. Running the existing commands with the required permissions let the workers start without modifying project configuration.
- The first production Chrome pass exercised add, remove, filtering, invalid-input focus, keyboard review, reload, reset, and storage recovery. Its console captured a 404 for Chrome's automatic favicon request. Added a favicon using the terminal mark from the site navigation.

### Day 1 — Milestone 5 (2026-12-17)

- **Catching clean-checkout CI traps before pushing:**
  - `tsc --noEmit` locally succeeded after `next build` because `.next/types` already existed on disk, whereas a clean CI runner running `typecheck` before `build` needs `next typegen` first; updating `package.json` `typecheck` to `next typegen && tsc --noEmit` fixes that failure mode proactively.
  - Verified `actions/checkout@v7` and `actions/setup-node@v7` against 2026 GitHub Actions releases before finalizing `.github/workflows/ci.yml` rather than assuming older `v4` tags.
- **Honest verification boundaries:**
  - Confirmed all six `docs/screenshots/*.webp` images visually before referencing them in `README.md`, verified `npm audit` (`0` vulnerabilities) outside the offline sandbox, and explicitly recorded that mobile Lighthouse scores remain pending because `lighthouse` CLI is not installed locally.
- **CI & Tooling Verification Lessons (Post-Milestone 5):**
  - *Monitoring real CI caught a real lockfile bug:* `npm install` had passed on Windows earlier while leaving `package-lock.json` missing `ajv@6.15.0` nested entries required by `npm ci` on Linux CI (`run 50022993655`). Running `npm install` + `npm ci --dry-run` resolved the lockfile mismatch cleanly.
  - *PowerShell CLI quoting trap in Lighthouse:* Unquoted `--only-categories=performance,accessibility,best-practices,seo` in PowerShell 5.1 splits on commas into separate arguments, producing an empty `categories: {}` JSON output. Removing the unquoted comma flag yielded the full mobile Lighthouse scores (`82`/`83` Performance, `100` Accessibility, `100` Best Practices, `100` SEO).
  - *Visual inspection caught screenshot artifacts:* First capture pass on port `3000` picked up a Next.js dev indicator badge (`N`) and captured before React hydrated the 2nd demo card; switching to an isolated production port (`3005`) and polling for `example-coding-assistant` produced clean `Validated workloads (2)` desktop and mobile screenshots.
- **Day 1 Retrospective Closeout (2026-12-17):** Confirmed ~3 hours worked and finalized the Day 1 `BUILD_LOG.md` entry reflecting genuine AI-assisted debugging across dependency compatibility, official pricing verification, React hydration, Zod typing, Chrome DevTools connectivity, and CI lockfile synchronization.

### Day 2 — Milestone 1 (2026-12-18)

- **Catching over-optimistic Day 1 Gemini output limits during Day 2 re-audit:**
  - *Mistake from Day 1:* `gemini-4-carbon`, `gemini-4-neon`, and `gemini-4-hydrogen` initially stored `contextWindowTokens: 1_000_000` and `maxOutputTokens: 1_000_000`, while `gemini-3.5-flash-lite` had `maxOutputTokens: null`.
  - *Correction:* Re-auditing official Google/DeepMind specs showed `1,048,576` unified context, a **`65,536` synchronous max output cap** on Gemini 4 (with 1M decode reserved for background long-decode mode), and **`64,000`** max output on `gemini-3.5-flash-lite`. Updating these prevents the engine from falsely accepting 200K-token synchronous output workloads on Gemini 4.
- **Exact `BigInt` pico-USD arithmetic vs. floating-point currency drift:**
  - *Engineering decision:* Rather than dividing `tokens / 1_000_000 * price` in IEEE-754 floats (which loses integer exactness above `9.007e15` tokens and introduces binary float noise like `0.30000000000000004`), scaling `pricePer1M` to integer `microUsd` (`10^-6`) makes `tokens * microUsdPer1M` an exact `BigInt` in `picoUsd` (`10^-12` USD), with a dedicated JSON-safe DTO serializer for future Day 3–4 APIs.
- **Engine caught a test expectation oversight on OpenAI's `272K` cliff:**
  - In the `10`-workload `BigInt` volume test (`1,000,000` input tokens on `gpt-6-luna`), our initial hand-calculation mistakenly used the `<= 272K` standard rate (`$0.10/$0.50` -> `$1.05B/mo`) instead of the `> 272K` long-context rate (`$0.20/$0.75` -> `$2.075B/mo`). The engine's threshold resolver fired correctly and exposed the arithmetic oversight in the test assertion.

- **Day 2 Milestone 2 (Task-Aware Recommendations & Matrix Gaps):**
  - While building `src/data/model-tiers.ts` from `MODEL_TIERS.md`, caught that `classification_extraction` lacked Frontier placements (`claude-opus-5-5`, `gemini-4-carbon`, `gpt-6.3-astra`), which would have caused `must_stay_frontier` classification workloads (including `EXAMPLE_WORKLOADS[0]`) to report "no verified quality placement" even though Frontier models excel at complex structured extraction. Added those three evidence-backed Frontier entries consistently across both `MODEL_TIERS.md` and `src/data/model-tiers.ts`.
  - While writing hand-calculated assertions for `classification_extraction`, initial human intuition assumed `claude-haiku-5-5` and `gpt-6-luna` (`$0.10/$0.50`) would win at `1,000` input / `500` output tokens; recalculating all candidates showed `ministral-8b-latest` (`$0.15/$0.15`, `$2.25/mo` vs `$3.50/mo`) is cheaper on `1,000:500` input-heavy ratios while `claude-haiku-5-5` (`verified`) beats equal-priced `openai/gpt-oss-20b` (`provisional`) on tie-breaking. Exported `computeSavingsPercentage` so zero-cost guard paths could also be unit tested directly.
- **Recommendation Confidence Safeguard Review:** In commit `89ae65d`, `recommendedModel` initially selected `topThree[0]`, which allowed `"provisional"` Mistral models (with `maxOutputTokens === null` and provisional task-tier evidence) to drive primary cost-savings claims. Added an explicit safeguard separating `recommendedModel` (verified-only) from `bestProvisionalAlternative` (`provisionalAdditionalMonthlySavingsPicoUsd`), plus an automated markdown-to-TypeScript parity test against `MODEL_TIERS.md`.
- **Day 2 Milestone 3 (Non-Greedy Evaluation & Rejection Accounting Bugs Caught by Tests):**
  - While testing `gemini-3.5-flash-lite` explicit `$1.00/1M/hr` cache storage at `1,000` req/mo (`flashLowVol`), our initial test assertion expected `$0` caching savings while only disabling `allowModelDowngrade: false`. The optimizer legally activated `multi_tier_routing` (`40%` to `gpt-6-luna`), saving `$0.0536/mo` (`53,600,000,000` pico-USD) via Luna's zero-storage cache! Disabling `allowMultiTierRouting: false` cleanly isolated Flash-Lite's storage threshold in the test while proving the pipeline catches cross-strategy interactions accurately.
  - Our initial DeepSeek test exposed that `else if (deepseekOffPeakPicoUsd === 0n)` suppressed pushing `"batch_processing"` into `rejectedStrategies` when DeepSeek off-peak savings succeeded; changed that guard to `else` so unsupported Batch API rejection is always transparently surfaced.
- **Milestone 3 Audit Catch (Pre-Discount Candidate Pruning):** Pre-filtering optimization candidates strictly by `candidateUncached < currentUncached` masked real savings whenever caching floor differences (`claude-haiku-5-5` `512` vs `gpt-6-luna` `1,024`) or Batch API access (`gemini-4-hydrogen` vs `deepseek-v4-pro`) reversed cost rankings after discounts. Expanding candidate search under active discount shares and adjusting telescoping attribution (`rawDowngradeDelta < 0n -> downgradeSavings = 0n`) fixed both accuracy and non-negativity.
- **Day 2 Milestone 4 (Sub-micro Formatting & Live Chrome Connectivity):**
  - While writing currency formatting tests (`3_500_000n` pico-USD = `$0.0000035`), IEEE-754 `(0.0000035).toFixed(6)` rounded to `"$0.000003"` while `500_000n` (`$0.0000005`) needed a `< $0.000001` floor so positive sub-micro-dollar amounts never mislead users into seeing `$0.00`. Updated `formatPicoUsdForDisplay` explicitly for `0n < absPico < 1_000_000n`.
  - Delegated browser screenshot/viewport inspection failed with `Could not find DevToolsActivePort ... (ENOENT)` because Chrome remote debugging (`chrome://inspect/#remote-debugging`) was closed on the host. Documented honestly rather than simulating browser screenshots.
- **Day 2 Milestone 5 Visual & Tooling Audit (`2026-12-19`):**
  - Headless Chrome screenshots caught KPI card overflow (`$39,800.00` / `$373,683.58` clipping inside `col-span-8` at `xl:grid-cols-4`) and literal backticks in `IllustrativePreview.tsx`—issues that unit tests and SSR markup assertions alone did not reveal. Container queries (`@container`) solved the narrow-column width issue cleanly without altering outer layout proportions.
  - Local Lighthouse CLI on Windows repeatedly kept a trailing child `chrome.exe` handle open after writing JSON reports (`lh-home-v2.json` and `lh-calc-v2.json`), requiring bounded timeouts and process cleanup; future deployed Vercel audits will provide cleaner performance benchmarking.
- **Day 3 Milestone 1 (SDK Defaults & Budget Bound Discovery):**
  - Inspecting installed `@google/genai@3.12.0` `dist/genai.d.ts` caught two subtle traps before writing code: `HttpRetryOptions.attempts` defaults to `5` (silent retry multiplication risk if omitted) and `ThinkingLevel` is an uppercase TypeScript enum (`ThinkingLevel.MINIMAL`), not lowercase `"minimal"`.
  - Replaced our initial unverified `8,000`-token static input estimate with a plan to call Gemini's free `countTokens` endpoint in Milestone 4 so pre-request budget reservations reflect exact system prompt + schema + user input tokens.
- **Day 3 Milestone 2 & Audit Fix (`2026-12-19`):**
  - *Documentation overwrite caught by audit:* Commit `66640f3` inadvertently replaced `DEVLOG.md` and `RETRO.md` instead of appending. Diffing against `14f6022` caught the loss of Day 1, Day 2, and Milestone 1 history before pushing; both files were restored from `14f6022` and updated strictly by appending.
  - *Parser and provenance gaps caught by audit:* Separating `parsePercentage` vs `parseRequestCount`, enforcing strict comma grouping, guarding multiplication overflow before `amount * 30` / `amount * 52`, wiring `normalizeDecodedIntakePayload` into `intake-service.ts`, and enforcing complete pairwise disjointness + null/populated attribution closed subtle edge cases that the initial Milestone 2 tests missed.
- **Day 3 Milestone 3 — Client Isolation & Visual Verification (`2026-12-19`):**
  - *Self-referential source-scan test:* Our new isolation test asserting `intake-client.ts` did not contain `@google/genai` initially failed on a JSDoc comment warning not to import it; updated the assertion to inspect import statements specifically so comments stay clear while real imports remain blocked.
  - *Visual screenshot catch:* Inspecting `d3-ai-review-mocked.png` revealed the `Avg input tokens` / `Avg output tokens` input boxes sat slightly lower than `Monthly requests` when their label + `Missing` badge wrapped onto two lines; aligned cleanly with `items-end`.
- **Day 3 Milestone 4 — Security Architecture & Honest Verification (`2026-12-19`):**
  - *Avoiding false concurrency claims:* Implemented the full Supabase PostgreSQL schema + atomic `FOR UPDATE` RPC functions (`supabase/migrations/20261219000001_intake_security.sql`) and unit-tested all state transitions with a clearly labeled in-memory test double, while explicitly documenting that real multi-instance PostgreSQL concurrency verification requires a live Supabase dev database and keeping `INTAKE_ENABLED=false` by default.
  - *Fail-closed budget protection:* Retained the full reservation on timeouts/provider errors and added `overrun_halted` kill-switch protection so uncertain billing states never silently release potentially spent funds back into the `$5/day` cap.
- **Day 3 Milestone 4 Security Audit (`2026-12-19`):**
  - *Three subtle production security gaps caught before migration:* (1) Per-date `halted` would have reset automatically on UTC midnight rollover — added single-row `public.llm_budget_guard` for a persistent global halt. (2) Unconditional `cf-connecting-ip` trust on Vercel could allow header spoofing — gated behind `TRUST_CLOUDFLARE_HEADERS=true` (default `false`) and switched IP validation to `node:net isIP()`. (3) `countTokens` SDK declaration explicitly warned that `AbortSignal` does not cancel server-side billing, reinforcing conservative retention on timeouts, and `intake-guard.ts` now fails closed rather than silently falling back to a character-length heuristic.
- **Day 3 Milestone 5 — Live Gemini Smoke Tests & Human Review Value (`2026-12-20`):**
  - *SDK runtime mismatch:* Calling `@google/genai@3.12.0` `ai.models.countTokens` with `config.systemInstruction` in Developer API mode threw synchronously (`only supported in Gemini Enterprise Agent Platform mode`), confirming why runtime smoke tests beat trusting `.d.ts` declarations alone.
  - *Real semantic nuance caught:* In live Scenario 2, Gemini accurately extracted all numeric fields and model IDs yet inferred `taskType: "chat"` instead of `"classification_extraction"` for `"Customer support triage"` — concrete evidence for keeping human draft review mandatory before deterministic cost optimization.
  - *Billing accounting clarity:* Distinguished `$0.003783` `usageMetadata`-computed smoke-test spend from a full Google Cloud Billing invoice, and documented why scratch `countTokens` differed by `+1` token from `generateContent`.
- **Day 4 Milestone 6 — Recharts Integration & IP Helper Drift (`2026-12-20`):**
  - *Test-caught contract mismatch:* Our new `POST /api/leads` rate-limit test returned `429` instead of `503` on the final independent-IP check because `lead-store.ts` omitted the second `onVercel` boolean parameter added in `f2b3f3d` to `extractTrustedClientIp(headers, onVercel)`. Passing `env.VERCEL === "1"` aligned lead capture with the hardened intake IP trust model.
- **Day 4 Milestone 7 — Strict Snapshot Sanitization & Fail-Closed Integrations (`2026-12-20`):**
  - *Zero-dependency Resend REST adapter:* Used native `fetch` with explicit `response.ok && typeof body.id === "string"` verification so TokenWise never claims an email was sent unless Resend returns a confirmed message ID, and cleanly degrades to share links when credentials are absent.
  - *Privacy-first sharing:* Built an explicit allowlist `PublicReportSnapshotSchema` (`.strict()`) so accidental fields like `userEmail` or `rawPrompt` are rejected before reaching PostgreSQL or public `/r/[slug]` pages.
  - *Milestone 7 pre-push security audit catch:* Client-submitted snapshots could let a malicious caller POST fake savings numbers to generate an official-looking `/r/[slug]` link. Moving `runCalculatorAnalysis` execution onto the server inside `POST /api/reports` and rejecting email patterns in public report titles/labels closed both manipulation and PII leakage vectors before pushing.
- **Day 5 Milestone 8 (`2026-12-21` — Protected Preview Debugging & Verification):**
  - *Suspected schema-complexity mismatch (`z.toJSONSchema`) & `503` masking:* Testing live Gemini behind Vercel Auth on `preview/gemini-test` surfaced two blind spots: (1) `formatIntakeErrorMessage` checked `error.status === 503` before `MISSING_CONFIG`/`INVALID_CONFIG`, masking distinct failure causes behind identical UI copy, and (2) `z.toJSONSchema(IntakeExtractionPayloadSchema)` emitted `11` `anyOf` unions plus large numeric bounds (`1..1,000,000,000`) that `:countTokens` does not compile for constrained decoding. Because the earlier build omitted upstream status logging in `errors.ts`, the exact upstream HTTP error from that failed run was not captured, making schema complexity the primary suspected cause rather than a logged confirmation.
  - *Resolution:* Simplifying `buildGeminiIntakeJsonSchema()` to the flat smoke-test-proven JSON Schema (keeping full Zod validation post-response), aligning `systemInstruction`/`contents`/`generationConfig` identically across `:countTokens` and `generateContent`, and logging `{ stage, model, errorName, upstreamStatus, upstreamCode }` safely resolved the `PROVIDER_ERROR` on the next live Preview Example A run (`91de124`, `HTTP 200`, `3.29s`, `933,600,000` pico-USD / `$0.0009336` estimate, `$2,200` → `$1,402.50` / `36.3%` savings) while keeping public Production `INTAKE_ENABLED=false`.
- **Day 5 Milestone 9 (`2026-12-21` — Bundle Prefetch & Chart Axis Audit):**
  - *Prefetch & dynamic-import discovery:* Live Production Lighthouse showed `71` / `68` Performance because Next.js `<Link href="/calculator">` prefetched a `772 KiB` chunk (`recharts` + `zod`) onto `/`, and `/calculator` loaded `OptimizationResultsPanel` + `SavingsCharts` + `ExtractedWorkloadReview` eagerly on initial mount. Splitting those behind `next/dynamic` and setting `prefetch={false}` on landing CTAs lifted local `next start` scores to `88` (`/`) and `93` (`/calculator`) without regressions.
