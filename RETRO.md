# TokenWise — Project Retrospective (`RETRO.md`)

> **Status:** Initial Day 1 outline + live engineering evidence log.
> **Final assignment requirement:** Complete five structured retrospective answers of **150–400 words each** at the end of Day 6, grounded in actual experiences recorded throughout the build.

---

## Planned Final Retrospective Questions (150–400 Words Each)

1. **What worked well in the architecture and engineering workflow?** *(Pending Day 6 completion)*
2. **Which technical or product assumption proved wrong, and how did you adapt?** *(Pending Day 6 completion)*
3. **How did you use AI assistance effectively, where did it make mistakes, and how did you verify/correct its output?** *(Ongoing evidence logged below; final synthesis pending Day 6)*
4. **What would you change if rebuilding TokenWise from scratch with the same six-day constraint?** *(Pending Day 6 completion)*
5. **What did customer discovery and real usage teach you about the product?** *(Pending customer interviews and Day 6 completion)*

---

## Genuine AI-Assisted Development Evidence Log

### Day 1 — Milestone 1 (2026-12-17)

- **Workflow & boundary discipline:** Inspected the empty workspace (`d:\TokenWise-LLM Cost Optimizer`), Node.js `v22.16.0`, npm `10.9.2`, and Git `2.49.0` before writing any files, and split Day 1 into five verifiable milestones rather than generating the entire app in one pass.
- **Technical correction caught during Milestone 1 planning:**
  - *Initial mistake:* An early milestone summary and `.env.example` draft referenced LLM natural-language extraction as a "Day 2" feature.
  - *Correction:* Corrected the roadmap reference so Day 2 focuses on the deterministic cost/recommendation engine and **Day 3** owns the natural-language LLM intake boundary (`GEMINI_API_KEY` documented as Day 3 in `.env.example` and `DEVLOG.md`).
- **Dependency & tooling decisions verified against real outputs:**
  - Avoided blindly installing `latest` unpinned packages by checking `eslint-config-next@16.5.3` peer dependencies first; discovered `typescript@7.0.2` fell outside `>=4.8.4 <6.1.0` and pinned `typescript@^5.9.3` alongside `eslint@^9.39.5`.
  - Caught and fixed a Vitest CJS/ESM config loader warning (`vitest.config.ts` -> `vitest.config.mts`) after reading the actual `vitest run` output.
  - Verified `npm run build` in an environment able to reach `fonts.googleapis.com` after `next/font/google` failed in the network-isolated sandbox, and documented the exact constraint in `DEVLOG.md` rather than masking it.
