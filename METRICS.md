# TokenWise — Product Metrics & Guardrails (`METRICS.md`)

> **Status:** Initial Day 1 outline.  
> **Final assignment requirement:** Complete metrics framework of **200–500 words** by Day 6 defining activation, engagement, trust, and cost-control metrics.

---

## Planned Metrics Framework (Target: 200–500 Words)

1. **North Star Metric**
   - *[Pending]* — Completed savings audits reviewed/exported per week (or validated workloads analyzed with actionable non-zero optimization paths).
2. **Activation & Funnel Metrics**
   - Landing page (`/`) → Calculator (`/calculator`) click-through rate.
   - Manual vs. Day 3 natural-language intake completion rate.
   - Calculator start → `Review workload` / Day 2 savings report completion rate.
3. **Retention & Sharing Signals**
   - Repeat browser visits (`localStorage` draft continuity) and Day 4 opt-in email saves / `/r/[slug]` report share rate.
4. **Operational & Cost Guardrails (Days 3–5)**
   - Daily LLM intake spend vs. `DAILY_LLM_BUDGET_USD`.
   - Rate-limit trigger rate and Zod schema extraction failure/retry rate.
   - Mobile Lighthouse Performance (`>= 85`), Accessibility (`>= 90`), and Best Practices (`>= 90`) on deployed Vercel URL.
