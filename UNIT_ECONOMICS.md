# TokenWise — Unit Economics (`UNIT_ECONOMICS.md`)

> **Status:** Day 6 unit economics model combining **actual observed pre-launch measurements (Days 3–5)** with **illustrative scale projections**. **Zero real customer revenue or production volume is claimed.**

---

## 1. Observed Per-Report Variable Costs (Pre-Launch Measurements)

TokenWise supports two intake paths with sharply different variable cost profiles:

- **Manual Calculator Path (`$0.00` LLM Cost):** Workload validation, `BigInt` pico-USD optimization, and Recharts rendering run deterministically without external LLM calls. Unsaved drafts stay in browser `localStorage`.
- **Natural-Language AI Intake (`gemini-3.5-flash-lite`):** Verified official rates are **`$0.30 / 1M` input tokens** and **`$2.50 / 1M` output tokens** (covering visible JSON plus internal thinking tokens). Observed usage-metadata estimates across controlled pre-launch runs:
  - *Day 3 Smoke Tests (`2026-12-20`, 3 synthetic scenarios):* Total `usageMetadata` estimate **`$0.003783`** (`$0.001115` single complete workload, `$0.001767` multi-workload, `$0.000900` incomplete workload), averaging **`$0.001261` per extraction** with `thoughtsTokenCount = 0`.
  - *Day 5 Protected Preview (`2026-12-21`, Example A on `91de124`):* Settled ledger `actual_pico_usd = 933,600,000` (**`$0.0009336`** `usageMetadata` estimate; prior pre-fix `retained` attempt recorded `324,812,800,000` pico-USD). These figures reflect server `usageMetadata` calculations, not audited Google Cloud Billing invoices.
- **Database, Hosting & Email Infrastructure (MVP Free Tiers):** Production currently runs on Vercel Hobby (`$0/mo`), Supabase Free (`$0/mo`, `500 MB` Postgres capacity storing rate limits, budget ledger, `lead_captures`, and `saved_reports`), and Resend Free (`$0/mo` up to `3,000` emails/month, restricted to the registered account email on `onboarding@resend.dev` until a custom domain is verified).

---

## 2. Illustrative Scale Projections (`1,000` vs. `10,000` Daily Reports)

Using the observed three-scenario smoke-test average (**`$0.001261` / AI extraction**) strictly as a planning baseline—not guaranteed future billing:

| Daily Report Volume | AI Adoption Share | Projected Daily LLM Cost | Projected Monthly LLM Cost (30d) | Platform Tier Notes (Projected) |
| --- | --- | --- | --- | --- |
| `1,000` reports/day | `0%` (Manual only) | `$0.00` | `$0.00` | Fits Hobby/Free compute & DB tiers unless share volume grows |
| `1,000` reports/day | `25%` (`250` AI calls) | `~$0.32` | `~$9.46` | Well under `$5/day` cap; ~`7,500` saved/emailed reports/mo exceeds free email quota if >10% email |
| `10,000` reports/day | `25%` (`2,500` AI calls) | `~$3.15` | `~$94.58` | Within `$5/day` ceiling; requires paid Supabase Pro (`$25/mo`), Vercel Pro (`$20/mo`), and paid Resend plan |
| `10,000` reports/day | `100%` (`10,000` AI calls) | `~$12.61` *(unbounded)* | `~$378.30` *(unbounded)* | Blocked above `$5/day` (`$150/mo` max) by `llm_daily_budget`; excess users degrade to `$0` manual entry |

---

## 3. Abuse Protection & Sustainability Logic

Two architectural choices keep TokenWise economically viable as a free acquisition tool for Meterline:
1. **Hard Cost Circuit Breakers:** Per-IP rate limiting (`5 req / 60s`), `countTokens` preflight checks, `4,096` combined output token caps, `16 KiB` body caps, and the atomic `$5/day` UTC ledger (`llm_budget_guard` persistent overrun halt) guarantee worst-case daily LLM spend stays bounded while preserving `100%` manual calculator uptime.
2. **Meterline Lead Attribution:** Value is captured through opt-in advisory leads (`MeterlineCtaCard`) and shareable `/r/[slug]` artifacts rather than subscription fees; unit economics depend on keeping per-report marginal cost near `$0.001–$0.002` while converting high-spend teams (`$500–$20,000/mo` LLM budgets).
