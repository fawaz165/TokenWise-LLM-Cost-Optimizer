# TokenWise — Test Suite Documentation (`TESTS.md`)

**Test Runner:** Vitest `5.1.2` (`vitest.config.mts`)  
**Current Total (Day 5–6 Final Polish — `2026-12-21`):** **14 Vitest files, 126 passing unit/integration tests + 11 real PostgreSQL 16 integration checks (`scripts/verify-postgres-security.mjs`)**

---

## How to Run Tests

```bash
# Run full test suite once (used in CI)
npm test

# Run Vitest in watch mode during development
npm run test:watch
```

---

## Existing Tests (Implemented — Day 1)

### 1. [tests/smoke.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/smoke.test.ts) — `2` tests
- **Purpose:** Verifies Vitest executes TypeScript test files with `@/*` path alias resolution and validates `/robots.txt` policies (`src/app/robots.ts` allows `/` and `/calculator`, disallows `/api/` and `/r/`).

### 2. [tests/pricing-catalog.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/pricing-catalog.test.ts) — `6` tests
- **Purpose:** Validates structural integrity and audit rules for the 21-model verified pricing catalog:
  1. All `6` required providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `groq`) exist with unique IDs, `https://` official URLs, and `YYYY-MM-DD` dates.
  2. At least `18` calculation-ready models exist with unique `(providerId, modelId)` composite keys.
  3. Every model links to a valid provider, uses `USD`, has positive finite `inputPer1M`/`outputPer1M`, and positive integer `contextWindowTokens`.
  4. Unsupported or unverified cache/batch prices are strictly `null` (never disguised as `0`), and supported cache/batch prices are positive and `<=` standard rates.
  5. Lookup helpers (`isValidProviderId`, `getProviderById`, `getModelsByProvider`, `isValidProviderModelPair`, `getModelById`) behave consistently.
  6. Regression audit: confirms future-dated Gemini 4 cache-write charges (`2027-01-12`) are `null` as of `2026-12-17` and Groq GPT-OSS rates match `groq.com/pricing` (`$0.33/$0.71` and `$0.17/$0.36`, non-stacking).

### 3. [tests/workload-validation.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/workload-validation.test.ts) — `8` tests
- **Purpose:** Validates `WorkloadSchema`, `WorkloadListSchema`, and `CalculatorFormSchema` invariants:
  1. Accepts valid single and multi-workload payloads.
  2. Rejects `0`, negative, decimal, `NaN`, `Infinity`, and oversized (`> 1,000,000,000`) monthly request counts.
  3. Rejects negative token counts, oversized tokens (`> 2,000,000`), and zero `avgInputTokens + avgOutputTokens` while allowing one side to be `0`.
  4. Rejects percentages `< 0`, `> 100`, `NaN`, and `Infinity`.
  5. Rejects unknown providers, unknown models, and provider/model mismatches.
  6. Rejects invalid task types and invalid quality requirements.
  7. Accepts all `6` task types, all `3` quality requirements, and documented upper boundaries (`MAX_WORKLOADS = 10`, `MAX_WORKLOAD_NAME_LENGTH = 80`) while rejecting `81`-character names.
  8. Rejects duplicate workload IDs (including whitespace-trimmed duplicates) and lists exceeding `MAX_WORKLOADS`.

### 4. [tests/workload-storage.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/workload-storage.test.ts) — `6` tests
- **Purpose:** Tests versioned browser `localStorage` persistence using an isolated in-memory `StorageLike` test double:
  1. Saves and reloads valid workload envelopes (`version: 1`) cleanly.
  2. Preserves the last valid saved draft when an invalid edit is passed to `savePersistedWorkloads`.
  3. Handles missing (`window === undefined`) and empty storage safely.
  4. Detects malformed JSON and schema-invalid payloads as `"corrupted"` without throwing.
  5. Detects version mismatches (`version: 99`) without erasing data before explicit `clearPersistedWorkloads`.
  6. Handles `SecurityError`/`QuotaExceededError` exceptions gracefully and strips unexpected non-schema keys (`userEmail`, `rawPrompt`) before serialization.

### 5. [tests/baseline-cost-engine.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/baseline-cost-engine.test.ts) — `11` tests (Day 2 Milestone 1)
- **Purpose:** Independently hand-calculated verification of the deterministic baseline cost engine (`src/lib/engine/`):
  1. Single-workload monthly & annual cost calculation (`gpt-6.3-astra`).
  2. Multi-workload aggregation without premature intermediate rounding.
  3. Valid zero-input or zero-output token workloads.
  4. OpenAI `272,000` token whole-request threshold boundary (`272,000` standard vs. `272,001` long-context).
  5. Anthropic Haiku 5.5 `100,000` token whole-request threshold boundary (`100,000` standard vs. `100,001` stepped rate).
  6. Combined `avgInputTokens + avgOutputTokens` context-window rejections and `maxOutputTokens` rejections (`qwen/qwen3.8-27b` `16,384`, `gemini-4-carbon` `65,536`).
  7. Unverified `maxOutputTokens === null` handling (`mistral-large-latest`) without inventing caps.
  8. Exact `BigInt` precision across `10` max-scale workloads (`10^16` tokens `> Number.MAX_SAFE_INTEGER`).
  9. Sub-cent micro-dollar precision (`$0.0000003` per token at `$0.30/1M`) and display formatting.
  10. Rejection of `NaN`, `Infinity`, negative counts, zero total tokens, provider/model mismatches, and duplicate IDs.
  11. JSON-safe serialization (`serializePortfolioBaseline`) confirming `BigInt` fields convert to exact decimal strings without throwing in `JSON.stringify`.

### 6. [tests/model-recommendations.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/model-recommendations.test.ts) — `13` tests (Day 2 Milestone 2 + Safeguard Fix)
- **Purpose:** Independently verified tests for the deterministic task-aware recommendation engine (`src/lib/engine/recommendations.ts` and `src/data/model-tiers.ts`):
  1. Evaluates all `6` task types (`chat`, `classification_extraction`, `summarisation`, `code_generation`, `rag_qa`, `agentic_multi_step`).
  2. Enforces all `3` quality requirements (`must_stay_frontier`, `good_enough`, `cheapest_that_works`), preserves Frontier tier when requested, and keeps provisional models (`mistral-large-latest`) out of `recommendedModel` while reporting separate provisional savings (`provisionalAdditionalMonthlySavingsPicoUsd`).
  3. Verifies task-specific placement differences (`chat` vs `code_generation` for the exact same workload parameters).
  4. Verifies verified primary recommendation selection (`claude-haiku-5-5` `$3.50/mo`), separate provisional upside (`ministral-8b-latest` `$2.25/mo`), top-3 preservation in `alternatives`, and exclusion of `pending_research` models (`ministral-3b-latest`).
  5. Excludes candidates violating combined context windows (`openai/gpt-oss-120b` `131,072` cap on a `150,000`-token workload).
  6. Excludes candidates violating verified `maxOutputTokens` caps (`gemini-4-hydrogen` `65,536` and `gemini-3.5-flash-lite` `64,000` on a `70,000`-output workload).
  7. Flags unverified `maxOutputTokens === null` (`mistral-large-latest` -> `provisional`, `outputLimitVerified: false`) and excludes preview/pending-research models (`qwen/qwen3.8-27b`).
  8. Verifies long-context pricing cliff ranking flips (`claude-haiku-5-5` vs `gpt-6-luna` at `50K` vs `120K` input tokens) and deterministic equal-price tie-breaking (`anthropic` before `openai`).
  9. Retains the current model (`retain_current`) when no strictly cheaper eligible alternative exists (`claude-opus-5-5` summarisation Frontier).
  10. Explicitly flags `qualityMismatchWarning` when the current model fails the requested quality tier (`gpt-6-luna` Economy under `must_stay_frontier`) without recommending a costlier model.
  11. Aggregates portfolio `BigInt` savings, confirms zero-cost baseline guard safety (`computeSavingsPercentage(0n, 0n) === 0`), and verifies JSON-safe DTO serialization (`serializePortfolioRecommendations`).
  12. Verifies safeguard retaining the current model when only provisional alternatives are cheaper (`gemini-4-hydrogen` on `chat` `good_enough`), exposing `$480/mo` separate provisional savings and zero primary savings.
  13. Parses `MODEL_TIERS.md` markdown tables programmatically to enforce `100%` parity with `MODEL_TASK_PLACEMENTS` in `src/data/model-tiers.ts`.

### 7. [tests/optimization-engine.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/optimization-engine.test.ts) — `12` tests (Day 2 Milestone 3 + Audit Fix)
- **Purpose:** Hand-calculated and invariant verification for all five optimization strategies and the non-double-counting pipeline (`src/lib/engine/optimization.ts` and `src/lib/engine/strategies/*`):
  1. Verified model downgrade calculations respecting task quality tiers.
  2. Non-greedy plan selection proving `retain_current` + prompt caching (`$244.40/mo` on `claude-sonnet-5-5`) beats uncached downgrade (`$375/mo` on `gemini-4-hydrogen` where `1,800 < 4,096` prefix floor).
  3. Exclusion of provisional models from primary optimized savings while preserving separate provisional upside.
  4. Minimum cacheable prefix boundaries (`512` Anthropic, `4,096` Gemini 4 with pre-`2027-01-12` no-write-surcharge verification) and `64`-token Mistral block increments.
  5. Separation of `repeatedPrefixPercent` vs `cacheHitRatePercent` (`80%` vs net-negative `10%` guard), `gemini-3.5-flash-lite` `$1/1M/hr` storage cost threshold (`1,000` vs `100,000` req/mo), and unsupported caching exclusion (`ministral-8b-latest`).
  6. `0%`, `30%`, and `100%` Batch API shares plus DeepSeek's separate off-peak UTC scheduling (`batch_processing` cleanly rejected).
  7. Multi-tier routing allocation (`allowModelDowngrade: false`), Downgrade vs Routing competition, `must_stay_frontier` protection, and invalid option rejection.
  8. Compatible stacking (Anthropic `claude-opus-5-5`) vs strict non-stacking and overlapping cache/batch segments (Groq `openai/gpt-oss-120b` `100%` batch vs `60%` batch + `50%` prefix).
  9. Separate illustrative `20%` Meterline committed-capacity scenario, no-savings workload, and zero-cost baseline safety.
  10. Multi-workload portfolio aggregation, `10^13`-token `BigInt` precision, universal non-negative/telescoping/segment-reconciliation invariants, and JSON-safe DTO roundtrip serialization.
  11. Verifies equal- or higher-list-price verified candidates (`claude-haiku-5-5` vs `gpt-6-luna` on `800`-token prefix; `gemini-4-hydrogen` Batch vs `deepseek-v4-pro`) are included in post-discount optimization search with non-negative telescoping attribution.
  12. Validates `OptimizationOptions` bounds (`cacheHitRatePercent`, `deepseekOffPeakSharePercent`, `cacheStorageHoursPerMonth`), explicit unverified cache-floor assumption disclosures, and recursive zero-`BigInt` JSON safety across serialized portfolio DTOs.

### 8. [tests/calculator-integration.test.tsx](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/calculator-integration.test.tsx) — `7` tests (Day 2 Milestones 4–5)
- **Purpose:** Integration and SSR markup checks bridging the `/calculator` UI and `/` landing preview to the deterministic engine:
  1. Multi-workload `runCalculatorAnalysis` execution across `EXAMPLE_WORKLOADS` (`2` workloads) with strategy breakdown reconciliation.
  2. `formatPicoUsdForDisplay` currency checks across `$0.00`, sub-micro-dollar (`< $0.000001`), sub-cent decimals, `$3.50`, and `$28,800.00`.
  3. Rejection of workload payloads exceeding verified model `contextWindowTokens` (`CONTEXT_WINDOW_EXCEEDED`) and `maxOutputTokens` (`MAX_OUTPUT_EXCEEDED`).
  4. `CalculatorAssumptionsSchema` bounds validation and deterministic savings recalculation when `cacheHitRatePercent` shifts from `80%` to `95%`.
  5. SSR rendering assertions for `OptimizationResultsPanel` and `WorkloadResultCard` covering zero-savings messaging, `Quality requirement mismatch` alert, `Provisional` badge + separate provisional upside banner, and the isolated `Illustrative Meterline Committed-Capacity` card.
  6. SSR rendering check confirming `IllustrativePreview` outputs exact `optimizeWorkload(EXAMPLE_WORKLOADS[0])` numbers without stray literal backticks.
  7. Verifies `@container` responsive KPI grid (`@md:grid-cols-2`, `@5xl:grid-cols-4`) renders million/billion USD values cleanly without clipping or truncation.

---

## Completed Browser E2E Verification (Day 2 Milestone 5 — `2026-12-19`)

- **Isolated Headless Chrome (`playwright-core` against local `next start`):** Verified `/` and `/calculator` across desktop (`1280x800`) and mobile (`375x812`) with `0` console errors, `0` React hydration warnings, `0` page errors, `0 px` horizontal overflow, `-17 px` KPI card right-edge clearance (zero card overflow), working Hero CTA navigation, demo load -> review -> calculate -> `80%` to `95%` cache-hit recalculation (`$31,140.30` -> `$31,806.98`), `150%` invalid-assumption pause + reset, `localStorage` reload persistence (`2` workloads), and immediate stale-result clearing + warning notice after editing `requestsPerMonth`.

### 9. [tests/intake-gemini.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/intake-gemini.test.ts) — `11` tests (Day 3 Milestone 1 + Day 5 Preview Fixes — Mocked)
- **Purpose:** Verifies server-only Gemini integration boundaries, strict draft validation, safe error mapping, usage metadata accounting, and disabled public endpoint safety without live API calls:
  1. Server env configuration validation, defaults, missing key (`MISSING_CONFIG`), and invalid bounds without leaking secrets.
  2. Valid single-workload structured extraction and normalized `usageMetadata`.
  3. Multi-workload extraction preserving `null` missing fields, `ambiguousFields`, and `unsupportedModelMention`.
  4. Rejects empty (`400`) and oversized (`413`) input before invoking the LLM client.
  5. Rejects malformed JSON and schema-violating payloads (including unexpected extra keys like `estimatedSavingsPercent`).
  6. Maps timeout/cancellation (`TIMEOUT`, `504`) and raw provider errors (`PROVIDER_ERROR`, `503`) safely without leaking secret strings.
  7. Confirms `thoughtsTokenCount` is included in `billableOutputTokenCount` without double-counting inside `totalTokenCount`.
  8. Confirms `buildGeminiIntakeJsonSchema()` outputs a flat smoke-test-compatible JSON Schema without `$schema`, `anyOf`, numeric range bounds, or string/array length bounds.
  9. Verifies `countInputTokens` and `extractWorkloadDrafts` transmit identical `systemInstruction`, `contents`, and `generationConfig` (without `candidateCount`) using an offline mock `fetchImpl`.
  10. Verifies `extractSafeUpstreamErrorInfo` and sanitized `console.error` diagnostics log `{ stage, model, errorName, upstreamStatus, upstreamCode }` while redacting API keys and user prompts.
  11. Confirms `POST /api/intake` returns HTTP `503` `SERVICE_DISABLED` without invoking Gemini.

### 10. [tests/intake-validation.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/intake-validation.test.ts) — `8` test groups (`24+` assertions, Day 3 Milestone 2 — Mocked)
- **Purpose:** Comprehensive regression suite covering deterministic normalization, catalog resolution, provenance consistency, prompt-injection containment, and draft-to-canonical conversion without live Gemini credentials:
  1. Unambiguous quantity shorthand parsing (`500k`, `2 million`, `1.5 million`, `60 percent`, `30%`, `1,200`) and rejection of negatives, `>100%`, ranges, approximations, and unsafe integers.
  2. Daily (`30-day month`) and weekly (`52/12 weeks`) monthly conversions with disclosed assumptions and range limits.
  3. Exact/case-insensitive/alias catalog model resolution, ambiguous family names (`Claude Sonnet`, `GPT`), provider/model mismatches, and unsupported models.
  4. Valid complete drafts, incomplete drafts preserved for review, `10`-workload cap acceptance, and `11`-workload rejection.
  5. Strict rejection of unauthorized financial fields, invalid `taskType` / `qualityRequirement`, negatives, out-of-range `%`, unsafe integers, unknown models, mismatches, and unknown providers.
  6. Rejection of conflicting provenance (`supplied` + `missing`, or `missing` field with non-`null` value).
  7. Mocked prompt-injection containment verifying system/user separation, rejection of injected extra fields (`apiKey`, `savingsPercent`), and rejection of markdown-wrapped JSON.
  8. Complete draft conversion to canonical `WorkloadSchema` and strict rejection of incomplete drafts at the calculation boundary.

### 11. [tests/intake-ui.test.tsx](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/intake-ui.test.tsx) — `10` tests (Day 3 Milestone 3 + Day 5 UI Regression — Mocked)
- **Purpose:** Verifies client-side intake isolation, error mapping, illustrative examples, accessible input modes, editable draft review rendering, and max-10 enforcement without paid Gemini calls:
  1. Confirms `src/lib/ai/intake-client.ts` import lines never reference `@google/genai`, `gemini-client`, `intake-service`, `./config`, or `GEMINI_API_KEY`.
  2. Confirms `3` illustrative examples reference valid catalog models (`claude-sonnet-5-5`, `gpt-6.3-astra`, `gemini-4-carbon`) plus incomplete Example C.
  3. Validates empty (`400`) and oversized (`> 4,000` chars, `413`) input client-side before issuing HTTP requests.
  4. Maps `503` service disabled, `429` rate limit, budget exhaustion, `504` timeout/abort, network failures, and schema-invalid responses safely.
  5. Validates a mocked successful extraction payload end-to-end through `convertDraftToWorkload`.
  6. Renders accessible `WorkloadInputMode` tabs, `NaturalLanguageIntake` form/privacy/availability notice, and `IntakeErrorNotice`.
  7. Renders `ExtractedWorkloadReview` with `Supplied`, `Inferred`, `Missing`, `Unsupported model` badges, `30-day month` assumption, AI-claim disclaimer, and `max-10` append warning.
  8. Confirms `WorkloadCalculator` keeps `Manual entry` active by default alongside `Describe with AI`.

## Completed Browser Verification (Day 3 Milestone 3 — `2026-12-19`)
- **Isolated Headless Chrome (`playwright-core` against local `next start`):** Verified `/calculator` desktop (`1280x800`) and mobile (`375x812`) with `0 px` horizontal overflow, `0` page errors, `0` hydration warnings, real disabled `POST /api/intake` (`HTTP 503`) triggering friendly manual fallback while preserving description, and isolated Playwright-mocked draft review fixture showing `Supplied`/`Inferred`/`Missing`/`Needs confirmation` badges and `30-day month` assumption. Screenshots saved under `docs/screenshots/d3-ai-*.png` (`d3-ai-review-mocked.png` explicitly captures the mocked fixture, not a live Gemini call).

---

### 12. [tests/intake-security.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/intake-security.test.ts) — `22` tests (Day 3 Milestone 4 — Unit Tests w/ Test Double)
- **Purpose:** Tests server-only security configuration, bounded body streaming, trusted IP HMAC hashing, exact `BigInt` pico-USD billing bounds, feature gate (`INTAKE_ENABLED`), per-IP rate limiting (`5 req / 60s`, `Retry-After`, independent IPs, window expiry), atomic budget reservation/settlement/duplicate/overrun/rollover semantics, and fail-closed `503` behavior.

### 13. Real PostgreSQL 16 Integration & Concurrency Verification (`scripts/verify-postgres-security.mjs` — `2026-12-20`)
- **Environment:** Disposable local Docker container (`postgres:16-alpine`, bound strictly to `127.0.0.1:54339`, removed immediately after verification; live Supabase spending records untouched).
- **Verified checks (`11/11 PASS`):**
  1. Supabase-compatible roles (`anon`, `authenticated`, `service_role`).
  2. Exact migration `supabase/migrations/20261219000001_intake_security.sql` applied cleanly.
  3. All `4` security tables (`intake_rate_limits`, `llm_daily_budget`, `llm_usage_events`, `llm_budget_guard`) exist with RLS enabled.
  4. All `3` `SECURITY DEFINER` RPCs exist (`consume_intake_rate_limit`, `reserve_llm_daily_budget`, `settle_llm_daily_budget`).
  5. Permission boundaries: `anon` and `authenticated` denied on all tables and RPCs; `service_role` denied direct table access and restricted to RPC execution.
  6. Concurrent rate limiting (`10` parallel sessions, `p_limit = 5`) → exactly `5` allowed, `5` blocked with `retry_after_seconds >= 1`, independent client allowed.
  7. Expired rate-limit bucket opportunistic cleanup verified.
  8. Concurrent reservations near `$5.00` cap (`8` parallel × `$0.01` with `$0.02` left) → exactly `2` granted, `6` rejected (`budget_exceeded`).
  9. Concurrent duplicate `request_id` (`6` parallel identical UUIDs) → `1` reserved, `5` `duplicate_request`, zero double-charge.
  10. Idempotent settlement & exact `pico_usd` ledger reconciliation (`true|true`).
  11. Pre-midnight UTC rollover settlement, persistent global overrun halt across UTC dates (`budget_halted`), and fail-closed RPC validation (`cap > $5`, invalid model, non-UTC date).
- **Remaining limitation:** Three capped live Gemini `3.5-flash-lite` smoke tests passed on `2026-12-20` (`$0.003783` total actual cost, `thoughtsTokenCount: 0`, `promptTokenCount = countTokens + 1`), and `d3-ai-review-live-replay.png` captured Scenario 3 rendered cleanly in `/calculator` (`0` console/hydration/page errors, `0 px` overflow, `leaksRawPrompt: false`). `INTAKE_ENABLED` remains `false` by default; `3` smoke tests do not guarantee universal future billing behavior.

### 14. [tests/milestone6-charts-leads.test.tsx](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/milestone6-charts-leads.test.tsx) — `5` tests (Day 4 Milestone 6 + Day 5 Milestone 9)
- **Purpose:** Tests pure chart data transformation directly from `PortfolioOptimizationResult`, `computeUsdAxisTicks` / `formatUsdAxisTick` duplicate-label prevention (`$2k`, `$2M`, sub-dollar ranges), accessible SSR rendering of `SavingsCharts` (including zero-savings fallback) and `MeterlineCtaCard`, strict `LeadCaptureSchema` bounds, and `POST /api/leads` (`413` oversized body, `400` invalid email, `429` rate limit with `Retry-After`, `201` mocked persistence, and fail-closed `503`).
- **Browser verification (`verify-m6.mjs`, `verify-m9.mjs`):** Verified `/calculator` desktop (`1280x800`) and mobile (`375x812`) with `0 px` horizontal overflow, `0` console/page/hydration errors, clean Y-axis ticks on Example A (`$0`, `$600`, `$1.2k`, `$1.8k`, `$2.4k` and `$0`, `$150`, `$300`, `$450`, `$600`), and updated chart verification screenshot `docs/screenshots/m9-charts-fixed.png`.

### 15. [tests/milestone7-reports-email.test.tsx](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/milestone7-reports-email.test.tsx) — `4` tests (Day 4 Milestone 7)
- **Purpose:** Tests `144`-bit slug uniqueness/regex, strict `PublicReportSnapshotSchema` PII rejection (`userEmail`, `rawPrompt`), `POST /api/reports` (`413`, `201`), `GET /api/reports/[slug]` (`200` public, `404` private/missing, `400` invalid slug), Resend email delivery (`503` unconfigured, `502` missing message ID, `200` confirmed provider ID), and `SaveAndSharePanel` SSR rendering.
- **Browser & endpoint check (`verify-m7.mjs` & Milestone 9 live Production checks):** Confirmed `/api/reports/bad` → `400`, `/r/.../opengraph-image` → `200` (`image/png`, `32,908` bytes on Production), `0 px` desktop overflow, `0` page/hydration errors, and `POST /api/intake` `503 SERVICE_DISABLED` on Production.

## Completed Milestone 9 QA & Performance Summary (`2026-12-21`)

- **Mobile Lighthouse (after Milestone 9 dynamic-import & `prefetch={false}` optimization, local `next start`):** `/` scored **`88` Performance / `100` Accessibility / `100` Best Practices / `100` SEO** (`FCP 1.0 s`, `LCP 2.7 s`, `TBT 380 ms`, `CLS 0`), and `/calculator` scored **`93` Performance / `100` Accessibility / `100` Best Practices / `100` SEO** (`FCP 0.9 s`, `LCP 3.0 s`, `TBT 130 ms`, `CLS 0.019`) — up from the pre-optimization `62eff35` deployed baseline (`71` and `68` Performance). Re-auditing Production after pushing Milestone 9 changes remains pending push approval.
- **Security audit (`npm audit`):** `0` production and `0` total vulnerabilities.
