# TokenWise — Demo Video Script (`DEMO_SCRIPT.md`)

> **Target Length:** ~2 minutes 45 seconds (`~380` spoken words)  
> **Scope:** Accurate walkthrough of implemented features (`https://token-wise-llm-cost-optimizer.vercel.app`), clearly distinguishing disabled Production AI intake (`503 SERVICE_DISABLED`) from the verified protected Preview test (`91de124`) and remaining Day 6 customer interviews.

---

## Scene 1 — Hook & Value Proposition (`0:00 – 0:25`)
**Screen:** Landing page `/` (`HeroSection` → scroll to `IllustrativePreview` & `ProvidersSection`).  
**Narration:**
> "Teams building with LLMs often default to flagship models across every endpoint and overpay by 30% to 70%—but guessing cheaper models or ignoring caching floors and context cliffs breaks budgets and quality. I built **TokenWise** for Meterline: a deterministic LLM cost optimizer backed by a verified 21-model catalog across six providers—OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq—with explicit verification dates and zero fabricated testimonials."

---

## Scene 2 — Deterministic Calculator & Optimization Engine (`0:25 – 1:30`)
**Screen:** Click **Calculate my savings** → `/calculator`. Enter or load Example A (`anthropic / claude-sonnet-5-5`, `500,000` req/mo, `1,200` in / `200` out tokens, `chat`, `good_enough`, `60%` prefix, `30%` batch) → click **Review workload** → click **Calculate savings**.  
**Narration:**
> "On `/calculator`, engineers enter aggregate workload metrics—no API keys or prompts saved, only validated drafts in `localStorage`. Clicking **Review workload** checks context windows, output caps, and exact `BigInt` token totals before **Calculate savings** runs our deterministic `pico-USD` optimization engine.
> For this support chat workload, monthly spend drops from **\$2,200.00 to \$1,402.50**—saving **\$797.50 a month (36.3%)** via **\$550.00** in quality-matched model downgrade savings plus **\$247.50** from asynchronous batching (with **\$0.00** caching savings on this prefix length)—without double-counting discounts. Provisional recommendations stay isolated from primary savings, Meterline's 20% committed-capacity benchmark stays clearly separated, and Recharts charts render distinct currency axis ticks alongside editable assumptions."

---

## Scene 3 — Natural-Language Intake & Hardened Security (`1:30 – 2:10`)
**Screen:** Switch tab to **Describe with AI** → show neutral availability notice, `4,000`-char limit, and illustrative examples (show `503` manual fallback on public Production or show [d3-ai-review-live-replay.png](docs/screenshots/d3-ai-review-live-replay.png) / Preview test screenshot).
**Narration:**
> "For faster onboarding, **Describe with AI** uses Gemini solely to extract structured draft fields—never to compute costs—followed by mandatory human review of `Supplied`, `Inferred`, and `Missing` badges. Every request is guarded by HMAC-hashed IP rate limiting, `:countTokens` preflight checks, and an atomic \$5/day PostgreSQL budget ledger verified across 11 real PostgreSQL concurrency tests. Public Production keeps live AI gated off at `503` until a Google Cloud spend cap is configured, while manual entry works offline."

---

## Scene 4 — Opt-In Sharing, Dynamic OG Cards & Closing (`2:10 – 2:45`)
**Screen:** Scroll to `SaveAndSharePanel` → save a report → open `/r/[slug]` and `/r/[slug]/opengraph-image` → briefly show `MeterlineCtaCard`.  
**Narration:**
> "When teams want to share an audit, `POST /api/reports` recomputes the entire snapshot deterministically on the server, blocks/replaces email-address patterns, marks `/r/[slug]` `noindex` with an explicit privacy warning, generates a 144-bit share link with a dynamic Open Graph preview, and supports Resend email delivery. Under the hood: Next.js App Router, TypeScript strict mode, Zod, Vitest with 126 passing tests, and 0 `npm audit` vulnerabilities."
