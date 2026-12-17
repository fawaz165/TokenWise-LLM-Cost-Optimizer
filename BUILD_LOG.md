# TokenWise — Build Log (`BUILD_LOG.md`)

> **Note:** Entries are written strictly after each development day finishes, with actual hours and personal observations confirmed by the author. Day 2–6 entries will be added only on those respective days.

---

## Day 1 — 2026-12-17
**Hours worked:** [Pending actual time confirmation]
**Shipped today:**
- Initialized Next.js `16.5.3` App Router project (`tokenwise`) with strict TypeScript `5.9.3`, Tailwind CSS v4, ESLint `9.39.5`, Vitest `5.1.2`, `.gitignore`, `.env.example`, and GitHub remote `origin/main`.
- Researched and compiled a verified `21`-model pricing catalog across `6` providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `groq`) with `PRICING_SOURCES.md` and task-specific quality tiers in `MODEL_TIERS.md` (no cost engine yet).
- Built the 10-section responsive landing page (`/`) and `LANDING_COPY.md` with Server Components by default and accessible client navigation/FAQ controls.
- Built the validated multi-workload manual calculator (`/calculator`) using Zod + React Hook Form, versioned `localStorage` persistence with corruption recovery, `BigInt` token summary review, and desktop/mobile screenshots (`docs/screenshots/*.webp`).
- Configured GitHub Actions CI (`.github/workflows/ci.yml`), `21` passing Vitest unit tests across `4` files, and all `14` Day 1 root documentation files.
**Learned:** [Pending your confirmation — e.g., cross-provider pricing cliffs/non-stacking rules, separating future-effective Gemini 4 `2027-01-12` cache-write rates from active `2026-12-17` rates, and React 19 `set-state-in-effect` / `BigInt` token aggregation lessons]
**Stuck on:** [Pending your confirmation — e.g., Windows sandbox network isolation for npm/GitHub/font fetches, and initial Chrome DevTools MCP `DevToolsActivePort` connection issue resolved before capturing Milestone 4 screenshots]
**Tomorrow:** Day 2 — Implement the deterministic cost calculation and optimization recommendation engine (`src/lib/engine/`), task-specific model routing/downgrade logic, caching/batch/cliff math, and `>= 5` unit tests covering real provider rules.
