# TokenWise — Official LLM Pricing Sources (`PRICING_SOURCES.md`)

**Verification Date:** `2026-12-18` (Re-verified across all 21 models on Day 2)
**Currency Normalization:** All token prices are normalized to **USD per 1,000,000 tokens (1M)**.
**Catalog Implementation:** [src/data/pricing-catalog.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/src/data/pricing-catalog.ts) (`21` calculation-ready models across `6` providers).
**Missing Data Policy:** Unsupported features (`unsupported`) and unconfirmed fields (`unverified`) are stored as `null` rather than `0`.

---

## 1. OpenAI (`openai`)

- **Primary Official Sources:**
  - https://openai.com/api/pricing/
  - https://platform.openai.com/docs/pricing
- **Verified Date:** `2026-12-18`
- **Verified Models (Standard Tier: `<= 272,000` input tokens):**

| Model ID | Display Name | Tier | Input / 1M | Output / 1M | Cache Read / 1M | Cache Write / 1M | Batch In / Out | Context Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `gpt-6.3-astra` | GPT-6.3 Astra | Flagship | \$8.00 | \$40.00 | \$0.40 (`0.05x`) | \$10.00 (30m, `1.25x`) / \$20.00 (12h, `2.5x`) | \$4.00 / \$20.00 | 1,050,000 |
| `gpt-6.2-sol` | GPT-6.2 Sol | Mid | \$2.00 | \$10.00 | \$0.10 (`0.05x`) | \$2.50 (30m) / \$5.00 (12h) | \$1.00 / \$5.00 | 1,050,000 |
| `gpt-6.1-terra` | GPT-6.1 Terra | Mid | \$1.00 | \$5.00 | \$0.05 (`0.05x`) | \$1.25 (30m) / \$2.50 (12h) | \$0.50 / \$2.50 | 1,050,000 |
| `gpt-6-luna` | GPT-6 Luna | Economy | \$0.10 | \$0.50 | \$0.01 (`0.10x`) | \$0.125 (30m) / \$0.25 (12h) | \$0.05 / \$0.25 | 1,050,000 |

- **Caching & Conditional Rules:**
  - **Minimum cacheable prefix:** `1,024` tokens.
  - **272K context cliff:** Requests exceeding `272,000` input tokens trigger whole-request long-context pricing (`2x` input/cache rates and `1.5x` output rates applied to **all tokens in the entire request**, confirmed in OpenAI docs). Max output is `128,000` tokens across GPT-6 models.
  - **Batch & background tiers:** Standard Batch API (24h window) gives `50%` off and stacks with cached input (`$0.20/1M` on Astra). Background 2h/8h tiers offer `30%–40%` discounts.
  - **Research note:** Secondary summaries occasionally show `$0.20/1M` cached input for `gpt-6.2-sol`; the verified OpenAI rate card snippet explicitly specifies `$0.10/1M` cached read and `$2.50/1M` 30m cache write.

---

## 2. Anthropic (`anthropic`)

- **Primary Official Sources:**
  - https://claude.com/pricing
  - https://docs.anthropic.com/
- **Verified Date:** `2026-12-18`
- **Verified Models:**

| Model ID | Display Name | Tier | Input / 1M | Output / 1M | Cache Read / 1M | Cache Write / 1M | Batch In / Out | Context Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `claude-opus-5-5` | Claude Opus 5.5 | Flagship | \$4.00 | \$20.00 | \$0.20 (`0.05x`) | \$5.00 (5m, `1.25x`) / \$8.00 (1h, `2.0x`) | \$2.00 / \$10.00 | 1,000,000 |
| `claude-sonnet-5-5` | Claude Sonnet 5.5 | Mid | \$2.00 | \$10.00 | \$0.10 (`0.05x`) | \$2.50 (5m) / \$4.00 (1h) | \$1.00 / \$5.00 | 1,000,000 |
| `claude-haiku-5-5` | Claude Haiku 5.5 (`<=100K`) | Economy | \$0.10 | \$0.50 | \$0.01 (`0.10x`) | \$0.125 (5m) / \$0.20 (1h) | \$0.05 / \$0.25 | 1,000,000 |

- **Caching & Conditional Rules:**
  - **Minimum cacheable prefix:** `512` tokens across Claude 5.5 on Claude API / Anthropic-managed platforms.
  - **Haiku 5.5 `100K` prompt threshold:** Prompts `> 100,000` input tokens step up for the **entire request** to `\$0.50/1M` input, `\$2.50/1M` output, `\$0.05/1M` cache read, `\$0.625/1M` (5m write), and `\$1.00/1M` (1h write). Max output is `128,000` tokens across Claude 5.5 models.
  - **Batch stacking:** Flat `50%` Batch API discount stacks with prompt caching multipliers.
  - **Unverified research candidate:** `Claude Fable 5.2` appeared in pricing overviews (`\$8.00` input / `\$40.00` output, `0.025x` cache read), but its exact API model ID was not verified from model docs, so it is excluded from calculation-ready models.

---

## 3. Google Gemini (`google`)

- **Primary Official Source:**
  - https://ai.google.dev/gemini-api/docs/pricing
- **Verified Date:** `2026-12-18`
- **Verified Models:**

| Model ID | Display Name | Tier | Input / 1M | Output / 1M | Cache Read / 1M | Cache Write / Storage | Batch In / Out | Context Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `gemini-4-carbon` | Gemini 4 Carbon | Flagship | \$4.00 | \$20.00 | \$0.20 (`0.05x`) | None prior to 2027-01-12 (implicit) | \$2.00 / \$10.00 | 1,048,576 (65,536 sync out) |
| `gemini-4-neon` | Gemini 4 Neon | Mid | \$3.00 | \$15.00 | \$0.15 (`0.05x`) | None prior to 2027-01-12 (implicit) | \$1.50 / \$7.50 | 1,048,576 (65,536 sync out) |
| `gemini-4-hydrogen` | Gemini 4 Hydrogen | Mid | \$1.50 | \$7.50 | \$0.075 (`0.05x`) | None prior to 2027-01-12 (implicit) | \$0.75 / \$3.75 | 1,048,576 (65,536 sync out) |
| `gemini-3.5-flash-lite` | Gemini 3.5 Flash-Lite | Economy | \$0.30 | \$2.50 | \$0.03 (`0.10x`) | Explicit cache; \$1.00 / 1M / hr | \$0.15 / \$1.25 | 1,048,576 (64,000 max out) |

- **Caching & Conditional Rules:**
  - **Unified context & output limits (Day 2 audit update):** Gemini 4 models support `1,048,576` unified input+output context and `65,536` synchronous max output (expandable up to `1,048,576` via background long decode); `gemini-3.5-flash-lite` has `64,000` max output.
  - **No `>200K` context cliff on Gemini 4:** Unlike legacy Gemini 3.1 Pro, Gemini 4 models keep flat rates across the entire `1,048,576`-token context window.
  - **Gemini 4 implicit caching:** Minimum floor of `4,096` input tokens (explicit cache objects are not supported on Gemini 4). Multi-turn turns recompute a trailing `2,050`-token window at standard input price unless the new turn adds at least `2,050` tokens.
  - **Scheduled cache-write billing change (`2027-01-12`, NOT yet active as of `2026-12-18`):** Starting January 12, 2027, Gemini 4 cache writes will incur `1.25x` service-tier base input (`\$5.00` / `\$3.75` / `\$1.875` per 1M) with a minimum 5-minute TTL unless opted out. Because today is `2026-12-18`, the active catalog leaves `cacheWrite.shortTtlPer1M` as `null`.
  - **Batch API:** `50%` off input and output (including thinking tokens); cache hits inside batches retain caching savings.

---

## 4. Mistral AI (`mistral`)

- **Primary Official Sources:**
  - https://mistral.ai/pricing
  - https://docs.mistral.ai/
- **Verified Date:** `2026-12-18`
- **Verified Models:**

| Model ID | Display Name | Tier | Input / 1M | Output / 1M | Cache Read / 1M | Batch In / Out | Context Window |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mistral-large-latest` (`mistral-large-4-0`) | Mistral Large 4 | Flagship | \$0.70 | \$2.10 | \$0.07 (`10%`) | \$0.35 / \$1.05 | 1,000,000 |
| `mistral-small-latest` | Mistral Small 4 | Mid | \$0.15 | \$0.60 | Unverified (`null`) | \$0.075 / \$0.30 | 262,144 |
| `ministral-14b-latest` | Ministral 3 14B | Mid | \$0.20 | \$0.20 | Unverified (`null`) | \$0.10 / \$0.10 | 262,144 |
| `ministral-8b-latest` | Ministral 3 8B | Economy | \$0.15 | \$0.15 | Unverified (`null`) | \$0.075 / \$0.075 | 262,144 |
| `ministral-3b-latest` | Ministral 3 3B | Economy | \$0.10 | \$0.10 | Unverified (`null`) | \$0.05 / \$0.05 | 262,144 |

- **Caching, Batch & Conditional Rules:**
  - **Caching gaps handled honestly:** Automatic prompt caching in `64`-token blocks (`90%` off input) is confirmed on `mistral-large-latest` (`\$0.07/1M`). Mistral's own summary marked Small 4 and Ministral cached rates as not explicitly listed (`null`, `unverified`), even though one third-party tracker reported `\$0.015/1M` and `\$0.01/1M`.
  - **Promotional vs. list pricing variance:** Mistral Large 4 appears at `\$0.70/\$2.10` alongside a `\$1.36/\$4.18` list reference depending on promotional pricing.
  - **Batch API:** `50%` discount over a 24h window; whether batch stacks with caching is unverified (`null`).
  - **Regional & SLA multipliers:** EU/US regional inference adds `+10%`; Priority SLA adds `1.75x`.
  - **Unverified max output limits:** Official `docs.mistral.ai` documentation confirmed `1,000,000` (Large 4) and `262,144` (`256K`, Small 4 and Ministral 3 3B/8B/14B) context windows, while per-model `maxOutputTokens` remains `null` (unverified in official Mistral docs).

---

## 5. DeepSeek (`deepseek`)

- **Primary Official Source:**
  - https://api-docs.deepseek.com/quick_start/pricing
- **Verified Date:** `2026-12-18`
- **Verified Models:**

| Model ID | Display Name | Tier | Peak In / Out | Peak Cache Hit | Off-Peak In / Out | Off-Peak Cache Hit | Batch API | Context Window |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `deepseek-v4-pro` | DeepSeek V4 Pro | Flagship | \$1.32 / \$3.96 | \$0.044 | \$0.66 / \$1.98 | \$0.022 | Unsupported | 1,000,000 |
| `deepseek-flash` | DeepSeek V4.1 Flash | Economy | \$0.30 / \$1.20 | \$0.006 | \$0.15 / \$0.60 | \$0.003 | Unsupported | 1,000,000 |

- **Documented Provider Limitations & Rules:**
  - **Only 2 active model tiers:** DeepSeek exposes `deepseek-v4-pro` and `deepseek-flash` (with legacy aliases consolidated onto the V4 pipeline). Per assignment rules, we do not invent a third tier.
  - **No dedicated Batch API (`unsupported`):** Bulk async workloads reduce cost by scheduling during **Off-Peak UTC hours** (`50%` discount; all times outside Mon–Fri `01:00–04:00` and `06:00–10:00` UTC, plus all weekends and Chinese public holidays).
  - **Context caching:** Automatic on-disk KV prefix caching enabled by default with no write surcharge.

---

## 6. Groq (`groq` — Hosted Open-Weight Provider)

- **Primary Official Sources:**
  - https://groq.com/pricing
  - https://console.groq.com/docs/batch
- **Verified Date:** `2026-12-18`
- **Verified Models:**

| Model ID | Display Name | Tier | Input / 1M | Output / 1M | Cache Read / 1M | Batch In / Out | Context Window |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `openai/gpt-oss-120b` | GPT-OSS 120B (Groq) | Mid | \$0.33 | \$0.71 | \$0.17 | \$0.165 / \$0.355 | 131,072 |
| `openai/gpt-oss-20b` | GPT-OSS 20B (Groq) | Economy | \$0.17 | \$0.36 | \$0.09 | \$0.085 / \$0.18 | 131,072 |
| `qwen/qwen3.8-27b` | Qwen 3.8 27B Preview (Groq) | Flagship (Preview) | \$0.80 | \$4.00 | Unsupported (`null`) | Unverified (`null`) | 131,072 |

- **Audit Correction (`2026-12-17` / `2026-12-18`):** Checked `plugsky.com` secondary listing (`$0.15–$0.33` / `$0.60–$0.71` for `gpt-oss-120b`; `$0.075–$0.17` / `$0.30–$0.36` for `gpt-oss-20b`); retained official `groq.com/pricing` list rates (`$0.33/$0.71` and `$0.17/$0.36`) and confirmed `maxOutputTokens` (`65,536` for GPT-OSS, `16,384` for `qwen/qwen3.8-27b`).

- **Caching, Batch & Limitation Rules:**
  - **Batch & Cache do NOT stack (`batchStacksWithCache: false`):** On GPT-OSS models, automatic prompt caching (`50%` off input, ~2h TTL) and Batch API (`50%` off, 24h–7d window) cannot be combined for a compounding discount.
  - **Qwen Preview exclusions:** Groq does not offer cached input pricing on `qwen/qwen3.8-27b` (`unsupported`), and Batch API eligibility for the preview model was not confirmed (`unverified`).
  - **Llama limitation:** Meta Llama weights on Groq shifted to Enterprise/Contact Sales pricing for self-serve users, so they are excluded rather than inventing public list prices.

---

## 7. Milestone 3 Deterministic Optimization Modeling Rules (`2026-12-18`)

- **Cache Hit Rate vs. Repeated Prefix:** `repeatedPrefixPercent` determines candidate prefix tokens per request (`floor` + `64`-token blocks on Mistral); `cacheHitRatePercent` (default `80%`) determines hit vs. write-miss request shares independently.
- **Explicit TTL Writes & Storage Costs:** OpenAI/Anthropic apply `1.25x` (`30m`/`5m`) or `2.5x`/`2.0x` (`12h`/`1h`) write pricing (preserving `long_context` scaling); Gemini 4 (`>= 4,096` tokens) incurs standard input on misses prior to `2027-01-12`; `gemini-3.5-flash-lite` adds `$1.00/1M/hr x cacheStorageHoursPerMonth` (`720h` default) once per prefix and aborts caching if net cost fails to beat uncached cost.
- **Provider Non-Stacking & Off-Peak Policies:** Groq (`batchStacksWithCache: false`) and Mistral (`batchStacksWithCache: null`) restrict Batch and Prompt Caching to disjoint request slices; DeepSeek (`batchSupport: "unsupported"`) excludes Batch API and models off-peak UTC scheduling separately (`50%` conservative default schedulable share of `batchEligiblePercent`).
- **Committed Capacity:** Meterline's hypothetical `20%` discount applies strictly to baseline list spend and never stacks with caching, batch, or downgrade optimization.
