# TokenWise — Landing Page Copy (`LANDING_COPY.md`)

**Client:** Meterline  
**Category:** LLM API Cost Optimization  
**Status:** Implemented on `/` (landing copy updated for Milestone 9 consistency)

---

## Hero Copy

- **Headline (6 words, limit `<= 10`):**
  > Spend less on LLMs. Build more.

- **Subheadline (16 words, limit `<= 25`):**
  > Discover cheaper models, smarter pricing strategies, and potential API savings without compromising your workload's quality requirements.

- **Primary CTA** `Calculate my savings` opens `/calculator`.
- **Secondary CTA** `How it works` navigates to `/#how-it-works`.
- **Closing CTA** `Try the example workload` opens the calculator controls at `/calculator#workload-entries`.

---

## Illustrative Savings Preview (Reproducible Engine Example)

- **Label:** `Illustrative Engine Example — Not Verified Customer Results`
- **Example Scenario:** Computed dynamically by `optimizeWorkload(EXAMPLE_WORKLOADS[0])` using `2,000,000` requests/month on `GPT-6.3 Astra` (`1,200` input tokens with `70%` repeated prefix, `120` output tokens, `40%` batch-eligible, `classification_extraction`, `cheapest_that_works`). Users can click `Reproduce in calculator` -> `Load example workload (Demo)` -> `Calculate savings` to see identical deterministic numbers.
- **Social Proof Policy:** TokenWise intentionally includes **no invented testimonials, no fabricated customer counts, no fake company logos, and no unverified savings claims**.

---

## Supported Providers (No Endorsement Claimed)

TokenWise tracks verified public API rate cards across six provider categories:
1. OpenAI (`4` verified models)
2. Anthropic (`3` verified models)
3. Google Gemini (`4` verified models)
4. Mistral AI (`5` verified models)
5. DeepSeek (`2` verified models)
6. Groq — Hosted Open-Weight Inference (`3` verified models)

*Independent pricing research only; TokenWise claims no official partnerships or endorsements.*

---

## Frequently Asked Questions (5 Genuine Questions)

### 1. Is my data stored?
Unsaved manual workloads run locally in your browser's `localStorage` without user accounts, API keys, or prompt storage. Saving or emailing a report link (`/r/[slug]`) is strictly opt-in, excludes raw prompts, blocks/replaces email-address patterns, and uses `noindex` metadata—avoid entering personal names or confidential company details in public report titles.

### 2. How accurate is this?
TokenWise sources token rates, caching rules, batch discounts, and context-length cliffs directly from official provider pricing pages (verified `2026-12-18`). All financial calculations in the deterministic cost engine are computed with exact arithmetic—never guessed by an LLM. Scenario assumptions such as warm cache hit rates (`80%`) and routing shares (`40%`) are editable, and task-specific quality tiers (`Frontier`, `Capable`, `Economy`) remain directional baselines requiring evals before migrating traffic.

### 3. Do I need an API key or credit card to use TokenWise?
No. TokenWise is free, requires no sign-up, and never asks for your OpenAI, Anthropic, Google, Mistral, DeepSeek, or Groq API keys. You simply enter token counts, request volumes, and quality requirements.

### 4. What optimization strategies does TokenWise evaluate?
The deterministic optimization engine models five strategies without double-counting: task-appropriate model downgrades, prompt/context caching (accounting for minimum token thresholds, TTL write fees, and explicit storage), asynchronous batch processing (respecting non-stacking rules and DeepSeek's off-peak UTC scheduling), multi-tier request routing, and a separate illustrative `20%` Meterline committed-capacity benchmark.

### 5. What works without sign-in or server AI features?
You can use the verified 21-model pricing catalog, deterministic baseline/optimization calculator, Recharts savings charts, and opt-in saved shareable reports (`/r/[slug]`) on `/calculator` with zero API keys. Optional AI workload extraction is rate-limited and may be disabled in public environments while manual entry remains fully available.
