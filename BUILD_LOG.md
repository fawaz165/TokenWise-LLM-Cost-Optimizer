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

## Day 2 — 2026-12-18

**Hours worked:** 5 hours

**Shipped today:**
- Deterministic baseline LLM cost engine.
- Task-specific, quality-aware model recommendation engine.
- Verified versus provisional recommendation safeguards.
- Five optimization strategies with provider-specific discount restrictions.
- Double-counting prevention and exact financial calculations.
- Calculator integration with optimization results.
- Configurable optimization assumptions.
- Per-workload recommendations and separate committed-capacity scenarios.
- Automated regression tests and technical documentation.

**Learned:** LLM cost optimization requires more than comparing model prices. Quality requirements, context limits, caching costs, batch eligibility and discount compatibility must be considered together. Exact financial arithmetic is important for producing consistent and trustworthy savings estimates.

**Stuck on:** Long-context pricing thresholds, provisional model compatibility, discount stacking, financial precision and Chrome DevTools connectivity.

**Tomorrow:** Complete outstanding browser verification, responsive UI fixes and Lighthouse testing, then implement natural-language workload intake and API security.

> **Note for Day 3 Build Log:** Verification and closeout work completed on `2026-12-19` (Milestone 4 push/CI, isolated headless Chrome/Playwright verification, screenshots, KPI overflow fix, backtick removal, Lighthouse retries, `64`-test closeout, and Day 2 docs closeout) is logged separately under `2026-12-19` in [DEVLOG.md](file:///d:/TokenWise-LLM%20Cost%20Optimizer/DEVLOG.md) and will be accounted for with Day 3's confirmed working hours.
