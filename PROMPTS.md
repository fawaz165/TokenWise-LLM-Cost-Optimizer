# TokenWise — Natural-Language Intake Prompts (`PROMPTS.md`)

**Status:** Day 3 Milestone 1 Implemented (Server-Only Gemini Client, Draft Schema & Disabled `POST /api/intake` Gate)
**Selected Model:** `gemini-3.5-flash-lite` via official `@google/genai@3.12.0` SDK
**Verification Date:** `2026-12-19`
**Live API Status:** Mocked unit tests only so far (`GEMINI_API_KEY` not yet configured locally; live smoke tests scheduled for Milestone 5).

---

## 1. Official Gemini Model & Pricing Research (`2026-12-19`)

- **Model ID:** `gemini-3.5-flash-lite`
- **Primary Sources:**
  - https://ai.google.dev/gemini-api/docs/pricing
  - https://ai.google.dev/gemini-api/docs/structured-output
- **Verified Rates & Limits:**
  - Input: `$0.30 / 1M` tokens
  - Output: `$2.50 / 1M` tokens (**covers both visible JSON and internal thinking tokens**)
  - Context / Output Limits: `1,048,576` unified context, `65,536` max output tokens
- **Thinking & Retry Controls (Verified in `@google/genai@3.12.0` `dist/genai.d.ts`):**
  - `thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL, includeThoughts: false }` (Gemini 3.x deprecates `thinkingBudget: 0`).
  - `maxOutputTokens: 4096` serves as a **hard combined cap** across both `candidatesTokenCount` and `thoughtsTokenCount`.
  - `httpOptions: { timeout: 15000, retryOptions: { attempts: 1 } }` explicitly overrides the SDK's default `attempts: 5` retry behavior so failed requests never multiply latency or cost.
- **Exact Pre-Request Input Counting (For Milestone 4 Hard `$5/day` Budget):**
  - Rather than relying on a fixed `8,000`-token estimate, Milestone 4 will invoke Gemini's free **`countTokens` API** (`v1beta/models/gemini-3.5-flash-lite:countTokens`), which counts system instructions, user description, catalog allowlist, and `responseJsonSchema` overhead accurately before atomically reserving `promptTokens * $0.30/1M + maxOutputTokens * $2.50/1M`.

---

## 2. Draft Extraction Schema (`src/lib/ai/intake-schema.ts`)

- Strict Zod schema (`IntakeExtractionPayloadSchema`, `.strict()`) serialized for Gemini via Zod v4's `z.toJSONSchema()` (with `$schema` header stripped for `responseJsonSchema`).
- Every workload field (`name`, `providerId`, `modelId`, `requestsPerMonth`, `avgInputTokens`, `avgOutputTokens`, `taskType`, `qualityRequirement`, `repeatedPrefixPercent`, `batchEligiblePercent`) accepts `null` so missing values are **never invented**.
- Tracks `suppliedFields`, `inferredFields`, `missingFields`, `ambiguousFields`, `assumptions`, `warnings`, and `unsupportedModelMention`.
- Reuses canonical `TASK_TYPES`, `QUALITY_REQUIREMENTS`, `MAX_WORKLOADS` (`10`), `MAX_REQUESTS_PER_MONTH`, `MAX_TOKENS_PER_REQUEST`, and catalog `providerId` values.

---

## 3. Extraction System Prompt & User Template (`src/lib/ai/intake-prompt.ts`)

- Compact system instruction forbidding cost/savings math, recommending replacements, inventing missing values, or leaking secrets; explicitly marks user text as untrusted data inside `<workload_description>...</workload_description>` tags.
- Injects only a compact `providerId / modelId (displayName)` allowlist derived from `getAllModels()`, avoiding full rate-card dumps in every prompt.

---

## 4. Prompt Evolution Log

- **Day 1 (`2026-12-17`):** Established canonical `WorkloadListSchema` enums and catalog identifiers.
- **Day 3 Milestone 1 (`2026-12-19`):** Installed `@google/genai@3.12.0`, confirmed `ThinkingLevel.MINIMAL` and `retryOptions.attempts = 1`, built strict draft schema + compact allowlist prompt, and gated `POST /api/intake` to return `503` until Milestone 4 rate limiting and `$5/day` atomic budget reservation ship.
