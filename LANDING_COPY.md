# TokenWise — Landing Page Copy (`LANDING_COPY.md`)

**Client:** Meterline  
**Category:** LLM API Cost Optimization  
**Status:** Implemented on `/` (Day 1 Milestone 3)

---

## Hero Copy

- **Headline (6 words, limit `<= 10`):**
  > Spend less on LLMs. Build more.

- **Subheadline (16 words, limit `<= 25`):**
  > Discover cheaper models, smarter pricing strategies, and potential API savings without compromising your workload's quality requirements.

- **Primary CTA** `Review my workloads` opens `/calculator`.
- **Secondary CTA** `See calculator fields` opens `/calculator#workload-guide`.
- **Closing CTA** `Try the example workload` opens the calculator controls at `/calculator#workload-entries`.

---

## Illustrative Savings Preview (Clearly Labelled Example)

- **Label:** `Illustrative Example Only — Not Verified Customer Results (Cost Engine Ships Day 2)`
- **Example Scenario:** A hypothetical customer-support triage workload (`2,000,000` requests/month, `1,200` input tokens with `70%` repeated system/KB prefix, `250` output tokens, `40%` batch-eligible) migrating from a Frontier baseline to a task-matched Capable/Economy model with prompt caching and batching enabled.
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
On Day 1, TokenWise runs completely in your browser without accounts or backend databases. Your manual workload entries are saved locally in your browser's `localStorage` so your draft survives page reloads. We never store API keys, emails, or confidential prompts in `localStorage`. In Day 4+, saving or sharing a report by URL or email will be strictly opt-in and will store only structured workload metrics and calculated results.

### 2. How accurate is this?
TokenWise sources token rates, caching rules, batch discounts, and context-length cliffs directly from official provider pricing pages (verified `2026-12-17`). All financial calculations in the upcoming Day 2 cost engine are deterministic—never guessed by an LLM. However, task-specific quality tiers (`Frontier`, `Capable`, `Economy`) are directional baselines from public benchmarks and documentation; you should always validate any cheaper model on your own evaluation dataset before switching production traffic.

### 3. Do I need an API key or credit card to use TokenWise?
No. TokenWise is free, requires no sign-up, and never asks for your OpenAI, Anthropic, Google, Mistral, DeepSeek, or Groq API keys. You simply enter token counts, request volumes, and quality requirements.

### 4. What optimization strategies does TokenWise evaluate?
The upcoming Day 2 optimization engine models five deterministic levers: task-appropriate model downgrades, prompt/context caching (accounting for minimum token thresholds and cache write fees), asynchronous batch processing (respecting non-stacking rules and providers like DeepSeek that use off-peak UTC windows instead of a Batch API), multi-tier request routing, and committed capacity / reserved throughput trade-offs.

### 5. What is live today vs. coming in later phases?
Today (Day 1) provides the landing page, verified 21-model pricing catalog (`PRICING_SOURCES.md`), task-specific model tier guide (`MODEL_TIERS.md`), and validated manual workload intake (`/calculator` in Milestone 4). The deterministic cost/savings engine ships on Day 2, optional natural-language intake ships on Day 3, and shareable/emailed reports ship on Day 4+.
