# TokenWise — Natural-Language Intake Prompts (`PROMPTS.md`)

> **Status:** Initial Day 1 outline. Live LLM natural-language workload extraction is scheduled for **Day 3**.  
> **Rule:** The LLM is strictly restricted to converting unstructured workload descriptions into validated structured JSON. All financial calculations and model recommendations run exclusively in deterministic TypeScript logic (Day 2).

---

## Planned Target Schema & Inferred-Field Boundary (Day 3)

- **Core Workload Schema (Already Implemented in Day 1):** [src/lib/validation/workload.ts](file:///d:/TokenWise-LLM%20Cost%20Optimizer/src/lib/validation/workload.ts) (`WorkloadListSchema` supporting `1–10` workloads).
- **Planned Day 3 AI Provenance Wrapper:**
  - Extend extracted responses with per-field `inferredMetadata` tracking:
    - `source`: `"manual" | "ai_inferred"`
    - `confidence`: `"high" | "medium" | "low"`
    - `assumption`: short explanation of any estimated request volume, token size, prefix percentage, or batch percentage so the user can review and correct assumptions in `/calculator` before computing savings.

---

## Planned System & Extraction Prompt Structure (To Be Implemented Day 3)

*[Pending Day 3 implementation — will record the exact verbatim system prompt, JSON schema constraint, temperature/token limits, refusal/clarification handling, and at least 2 Vitest LLM-output validation tests.]*

---

## Prompt Evolution Log

- **Day 1 (`2026-12-17`):** Established the target `WorkloadListSchema` enums (`TASK_TYPES`, `QUALITY_REQUIREMENTS`), catalog provider/model IDs (`PRICING_MODELS`), and integer bounds (`MAX_REQUESTS_PER_MONTH`, `MAX_TOKENS_PER_REQUEST`) that Day 3 extraction outputs must satisfy.
- **Day 3 (Planned):** Draft, evaluate, and iterate on the Gemini extraction prompt using real messy user descriptions.
