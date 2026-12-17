# TokenWise — Test Suite Documentation (`TESTS.md`)

**Test Runner:** Vitest `5.1.2` (`vitest.config.mts`)  
**Current Day 1 Total:** **4 test files, 21 passing unit tests**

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

### 1. [tests/smoke.test.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/tests/smoke.test.ts) — `1` test
- **Purpose:** Verifies Vitest executes TypeScript test files with `@/*` path alias resolution configured.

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

---

## Planned Tests (Days 2–5 — Not Implemented Yet)

- **Day 2 — Deterministic Cost & Optimization Engine Tests (minimum `5` tests required):**
  - Baseline spend calculation across providers, including OpenAI `272K` cliff and Haiku `100K` threshold.
  - Prompt caching savings respecting minimum token floors and TTL write surcharges.
  - Batch API vs. DeepSeek off-peak UTC calculations, including Groq's non-stacking cache/batch rule.
  - Task-specific model downgrade recommendations respecting `must_stay_frontier` / `good_enough` / `cheapest_that_works`.
  - Annualized savings & zero-regression edge cases.
- **Day 3 — Natural-Language LLM Extraction Validation Tests (minimum `2` tests required):**
  - Valid structured JSON extraction mapping into `WorkloadListSchema` + `inferredMetadata`.
  - Malformed / adversarial LLM output rejection and safe fallback handling.
- **Days 4–5 — Report API & Rate-Limit Tests:**
  - Report persistence, unique public slug lookup, and rate-limit/budget guard enforcement.
