# TokenWise — Build Log (`BUILD_LOG.md`)

> **Note:** Entries are written after each development day finishes, recording confirmed working hours, shipped work, personal learning, blockers, and planned next steps. Day 2–6 entries will be added only on those respective days.

---

## Day 1 — 2026-12-17

**Hours worked:** Approximately 3 hours.

**Shipped today:** Initialized TokenWise using Next.js, TypeScript and Tailwind CSS. Created a pricing catalog covering 21 models across six LLM providers, a responsive landing page, a validated multi-workload calculator, LocalStorage persistence, GitHub Actions CI, 21 passing unit tests, six screenshots and 14 required documentation files, including drafts for upcoming milestones.

**Learned:** LLM pricing differs across providers, particularly in caching, batch processing and context-length thresholds. Learned the importance of verifying AI-generated research against official sources and validating implementation through automated and browser testing.

**Stuck on:** Dependency compatibility, inconsistent pricing information, React state hydration, Zod type compatibility and Chrome DevTools connectivity. Used AI-assisted debugging and verification to resolve these issues.

**Tomorrow:** Implement the deterministic cost calculation engine, model downgrade recommendations, caching, batch processing, routing, committed-capacity savings and comprehensive cost-engine tests.

---

## Day 2 — 2026-12-18 (Verified & Closed Out 2026-12-19)

**Hours worked:** [Pending actual time confirmation]

**Shipped today:** Re-verified all 21 official LLM pricing entries (`2026-12-18`) and built the deterministic baseline cost engine (`BigInt` token & `picoUsd` arithmetic with JSON-safe DTOs), task-aware model recommendations across all 6 tasks and 3 quality tiers with provisional auto-apply safeguards and `MODEL_TIERS.md` parity tests, five non-double-counting optimization strategies (downgrade, caching with floors/blocks/TTL writes/storage, Batch API vs. DeepSeek off-peak UTC, competing multi-tier routing, and separate illustrative 20% Meterline committed capacity), full `/calculator` integration with editable Advanced Assumptions and stale-result invalidation, reproducible server-rendered landing preview, 64 passing automated tests across 8 files, headless Chrome desktop/mobile verification (`0` console/hydration errors, `0 px` overflow), 6 updated screenshots, and local mobile Lighthouse audits (`/` Perf `83`, A11y `100`, BP `100`, SEO `100`; `/calculator` Perf `84`, A11y `100`, BP `100`, SEO `100`).

**Learned:** [Pending personal confirmation]

**Stuck on:** [Pending personal confirmation]

**Tomorrow:** Implement Day 3 natural-language workload intake (`POST /api/intake` with Gemini structured JSON extraction validated strictly by Zod, keeping all cost calculations deterministic) plus LLM-output validation tests.
