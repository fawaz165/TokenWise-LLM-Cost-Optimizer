- **Day 3 Milestone 2 (Provenance & Model Resolution Trade-Offs):**
  - Chose explicit alias allowlisting (`UNAMBIGUOUS_MODEL_ALIASES`) plus `AMBIGUOUS_FAMILY_NAMES` over fuzzy string matching so phrases like `"Claude Sonnet"` or `"GPT"` force user confirmation instead of silently attaching the wrong pricing tier.
  - Documented clearly that mocked prompt-injection tests prove Zod schema containment and system/user separation, not immunity against live adversarial prompts—Milestone 5 live testing and Milestone 4 hard budget/rate caps remain essential.

