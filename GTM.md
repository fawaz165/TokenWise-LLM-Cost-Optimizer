# TokenWise — Go-To-Market Plan (`GTM.md`)

> **Status:** Day 6 pre-launch GTM strategy for Meterline (`https://token-wise-llm-cost-optimizer.vercel.app`). **Zero live user traction, revenue, or customer interviews are claimed yet** — three genuine discovery interviews remain pending in [CUSTOMER_CONVERSATIONS.md](file:///d:/TokenWise-LLM%20Cost%20Optimizer/CUSTOMER_CONVERSATIONS.md).

---

## 1. Ideal Customer Profile & Product Wedge

TokenWise targets **backend engineers, AI product leads, and startup founders** spending roughly **\$500 to \$20,000 per month** on LLM APIs who default to flagship models (such as GPT-6.3 Astra or Claude Opus 5.5) and lack time to audit complex rate-card rules. Existing pricing calculators typically ignore minimum caching prefix floors, cache write TTL multipliers, long-context cliffs, and batch-versus-cache non-stacking restrictions.

TokenWise's wedge is a **zero-credential, deterministic pre-migration audit** on `/calculator`. Users enter aggregate request and token volumes—never API keys or production logs—and receive auditable monthly and annual savings backed by verified rate cards (`21` models across `6` providers, verified `2026-12-18`), explicit `Verified` versus `Provisional` quality labels, and editable scenario assumptions.

---

## 2. Initial Organic Distribution Channels (Launch Plan)

Because TokenWise serves technical buyers skeptical of inflated ROI marketing, initial distribution relies on transparent engineering channels rather than paid acquisition:

1. **Developer Community Launches:** Publish concise technical write-ups alongside **Hacker News (`Show HN`)** and AI engineering Slack/Discord communities explaining concrete rate-card pitfalls encoded directly in the engine (for example, OpenAI's whole-request `272K` context cliff, Anthropic Haiku's `100K` step-up, Mistral `64`-token cache block alignment, and Groq/Mistral non-stacking batch/cache rules).
2. **Open Verification Artifact Loop:** Reference [PRICING_SOURCES.md](file:///d:/TokenWise-LLM%20Cost%20Optimizer/PRICING_SOURCES.md), [MODEL_TIERS.md](file:///d:/TokenWise-LLM%20Cost%20Optimizer/MODEL_TIERS.md), and the reproducible sample workload breakdown on `/` (`Reproduce in calculator`) so engineers can verify every calculation independently.
3. **Structured Customer Discovery:** Use the eight-question script in [CUSTOMER_CONVERSATIONS.md](file:///d:/TokenWise-LLM%20Cost%20Optimizer/CUSTOMER_CONVERSATIONS.md) with three paying LLM API teams before broadening outreach, refining copy and defaults strictly around observed objections.

---

## 3. Product-Led Sharing & Meterline Conversion Loop

TokenWise embeds an organic internal-sharing workflow directly inside optimization results:

- **Zero-Friction Analysis:** Users evaluate scenarios locally with `localStorage` persistence (`tokenwise.workloads.v1`) and instant recalculation when tuning cache-hit or routing assumptions.
- **Internal Decision Artifacts (`/r/[slug]`):** Engineers optionally save a deterministic, PII-free public report snapshot (`POST /api/reports`) generating a cryptographic URL and dynamic Open Graph card (`/r/[slug]/opengraph-image`) suitable for pasting into co-founder Slack threads, architecture RFCs, or sprint tickets. Email delivery (`POST /api/reports/email`) currently operates under Resend's `onboarding@resend.dev` sandbox restriction until a custom sending domain is verified.
- **Meterline Advisory Conversion:** Teams ready to validate model downgrades, routing, or committed capacity submit an opt-in request through `MeterlineCtaCard` (`POST /api/leads`), routing qualified migration interest to Meterline without gating core calculator features behind sign-up.

---

## 4. Launch Readiness & Sequencing

Production routes, deterministic optimization, Supabase persistence, and rate limiting are live on Vercel while public `POST /api/intake` stays intentionally disabled (`503 SERVICE_DISABLED`) until a native Google Cloud spend cap is configured alongside the existing `$5/day` database guard. Immediate launch sequencing follows: complete three customer interviews → verify a custom Resend domain for universal report emailing → track early funnel activation using [METRICS.md](file:///d:/TokenWise-LLM%20Cost%20Optimizer/METRICS.md).
