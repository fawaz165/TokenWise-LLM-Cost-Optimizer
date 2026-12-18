# TokenWise — Landing Page Copy (`LANDING_COPY.md`)

**Client:** Meterline  
**Category:** LLM API Cost Optimization  
**Status:** Implemented on `/` (Day 2 Milestone 4 — Reproducible Engine Preview)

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
TokenWise runs locally in your browser without accounts or backend databases. Your manual workload entries are saved locally in your browser's `localStorage` so your draft survives page reloads. We never store API keys, emails, or confidential prompts in `localStorage`. In Day 4+, saving or sharing a report by URL or email will be strictly opt-in and will store only structured workload metrics and calculated results.

### 2. How accurate is this?
TokenWise sources token rates, caching rules, batch discounts, and context-length cliffs directly from official provider pricing pages (verified `2026-12-18`). All financial calculations in the deterministic cost engine are computed with exact arithmetic—never guessed by an LLM. Scenario assumptions such as warm cache hit rates (`80%`) and routing shares (`40%`) are editable, and task-specific quality tiers (`Frontier`, `Capable`, `Economy`) remain directional baselines requiring evals before migrating traffic.

### 3. Do I need an API key or credit card to use TokenWise?
No. TokenWise is free, requires no sign-up, and never asks for your OpenAI, Anthropic, Google, Mistral, DeepSeek, or Groq API keys. You simply enter token counts, request volumes, and quality requirements.

### 4. What optimization strategies does TokenWise evaluate?
The deterministic optimization engine models five strategies without double-counting: task-appropriate model downgrades, prompt/context caching (accounting for minimum token thresholds, TTL write fees, and explicit storage), asynchronous batch processing (respecting non-stacking rules and DeepSeek's off-peak UTC scheduling), multi-tier request routing, and a separate illustrative `20%` Meterline committed-capacity benchmark.

### 5. What is live today vs. coming in later phases?
Today provides the landing page, verified 21-model pricing catalog (`PRICING_SOURCES.md`), task-specific model tier guide (`MODEL_TIERS.md`), and the full deterministic savings calculator (`/calculator`). Optional natural-language intake ships on Day 3, and database-backed saved/shared reports ship on Day 4+.
