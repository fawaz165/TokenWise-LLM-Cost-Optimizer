# TokenWise — Unit Economics (`UNIT_ECONOMICS.md`)

> **Status:** Initial Day 1 outline.  
> **Final assignment requirement:** Complete unit economics analysis of **300–700 words** by Day 6 using actual measured token consumption from Day 3 AI intake and hosting/email/database pricing.

---

## Planned Cost & Margin Model (Target: 300–700 Words)

1. **Per-Report Variable Costs (To Be Measured Days 3–5)**
   - **Natural-language intake LLM call (Day 3):** Measured input + output tokens per extraction using a low-cost model (e.g., `gemini-3.5-flash-lite` or `gemini-4-hydrogen`) under `DAILY_LLM_BUDGET_USD` guardrails. Manual calculator submissions incur `$0` LLM cost.
   - **Database & rate-limit storage (Day 4+):** Supabase PostgreSQL row footprint per saved/shared report (`reports` + `rate_limits`).
   - **Transactional email (Day 4+):** Resend per-email cost for opt-in report delivery.
   - **Hosting & OG image generation (Days 4–5):** Vercel serverless/edge execution and cached `ImageResponse` assets.
2. **Cost at Scale (`1,000` vs. `10,000` reports/day)**
   - *[Pending Day 3–5 measurements]* — Sensitivity analysis across 100% manual vs. AI-assisted intake ratios.
3. **Abuse Prevention & Break-Even Path**
   - *[Pending]* — Role of DB-backed rate limits, daily LLM spend caps, and how TokenWise sustains zero-cost access for Meterline lead/brand value.
