# TokenWise — Task-Specific Model Quality Tiers (`MODEL_TIERS.md`)

**Verification Date:** `2026-12-18` (Re-verified alongside Day 2 pricing audit)
**Quality Tiers:**
- **Frontier:** Highest reliability on complex, open-ended, multi-step, or high-stakes reasoning tasks.
- **Capable:** Strong price-to-quality balance for standard production workflows and structured execution.
- **Economy:** High-throughput, low-latency, low-cost models suited to narrow, constrained, or easily verifiable workloads.

> **Important Qualification:** Task-tier placements are directional starting points based on public benchmarks (SWE-bench Pro/Verified/Multilingual, Terminal-Bench 4.0/4.1, LiveCodeBench, GPQA Diamond, AA Intelligence Index) and provider documentation. TokenWise **cannot guarantee** that any cheaper model will satisfy every production workload; teams must validate candidate downgrades against representative workload evals and golden datasets before migrating traffic.

---

## Evaluation Evidence Summary (Observed Sources)

- **Anthropic (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`):**
  - `claude-opus-5-5`: Reported ~`89.9%` on SWE-bench Pro and ~`93.9%` on SWE-bench Multilingual with adaptive thinking (`claude.com`, `anthropic.com`, `axontick.com`).
  - `claude-sonnet-5-5`: Reported ~`70.6%` on Terminal-Bench 4.0; positioned for everyday developer coding (`anthropic.com`, `developersdigest.tech`).
  - `claude-haiku-5-5`: Reported ~`39.2%` on Terminal-Bench; positioned for high-volume subagent search, classification, and routing (`claude.com`, `developersdigest.tech`).
- **OpenAI (`gpt-6.3-astra`, `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6-luna`):**
  - `gpt-6.3-astra`: Flagship on Vals Index, AA Intelligence Index, and Terminal-Bench 4.1 (`openai.com`).
  - `gpt-6.2-sol`: Mid-tier workhorse with strong OSWorld 2.0 / everyday agent performance (`openai.com`).
  - `gpt-6.1-terra` & `gpt-6-luna`: Efficient visual/structured reasoning and lightweight high-volume processing (`openai.com`).
- **Google Gemini (`gemini-4-carbon`, `gemini-4-neon`, `gemini-4-hydrogen`, `gemini-3.5-flash-lite`):**
  - `gemini-4-carbon`: Flagship long-horizon architecture/security reasoning, ~`60` AA Intelligence Index (`google.com`, `artificialanalysis.ai`).
  - `gemini-4-neon` & `gemini-4-hydrogen`: Adjustable thinking levels (`xhigh` default on Neon; `high` default on Hydrogen) for STEM/coding (`ai.google.dev`, `deepmind.google`).
  - `gemini-3.5-flash-lite`: Reported ~`75.0%` SWE-bench Verified, ~`79.0%` LiveCodeBench, ~`83.8%` GPQA Diamond under evaluation setups (`llmbenchmarks.io`, `ai.google.dev`).
- **Mistral (`mistral-large-latest`, `mistral-small-latest`, `ministral-*-latest`):**
  - `mistral-large-latest` (Large 4, ~1.05T MoE / ~49–52B active): Strong open-weight/enterprise DeepSWE & Terminal-Bench coding plus cybersecurity/law/finance (`mistral.ai`).
  - `mistral-small-latest` (Small 4, 119B MoE / ~6B active): Reported `71.2%` GPQA Diamond and up to `84%` AIME in high-reasoning mode (`mistral.ai`, `docsbot.ai`).
  - `ministral-3b/8b/14b-latest`: Edge-distilled models for low-latency throughput (`mistral.ai`, `artificialanalysis.ai`).
- **DeepSeek (`deepseek-v4-pro`, `deepseek-flash`):**
  - `deepseek-v4-pro` (1.6T total / 49B active MoE): Competitive on GPQA Diamond, agentic coding, and SimpleQA (`deepseek.com`, `openrouter.ai`).
  - `deepseek-flash`: High-throughput 1M-context reasoning/vision model (`deepseek.com`).
- **Groq Hosted Open-Weight (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`):**
  - `openai/gpt-oss-120b` (117B total / 5.1B active, Apache 2.0): Matches older `o4-mini`-class reasoning locally at ~500 tok/s on Groq (`openai.com`, `groq.com`, `huggingface.co`).
  - `openai/gpt-oss-20b` (21B total / 3.6B active): ~1,000 tok/s for ultra-low-latency structured tasks (`groq.com`).
  - `qwen/qwen3.8-27b`: Preview model; limited independent multi-task benchmark evidence collected so far.

---

## Task-Specific Model Placement Matrix

### 1. Chat (`chat`)

| Model ID | Proposed Tier | Status | Supporting Source | Reasoning | Limitations |
| --- | --- | --- | --- | --- | --- |
| `gpt-6.3-astra` | Frontier | Evidence-backed | OpenAI docs (`openai.com`) | Top conversational nuance, multimodal support, and tool use. | High token cost (\$8/\$40 per 1M) for routine support chat. |
| `claude-opus-5-5` | Frontier | Evidence-backed | Anthropic docs (`claude.com`) | Strong instruction adherence and long-horizon context handling. | Overkill latency/cost for short-turn FAQ chat. |
| `gemini-4-carbon` | Frontier | Evidence-backed | Google AI / AA Index | Leading general intelligence and multimodal conversation. | Paid tier required; high cost for simple chat. |
| `gpt-6.2-sol` | Capable | Evidence-backed | OpenAI docs (`openai.com`) | Explicitly positioned as the everyday production workhorse. | Less headroom on highly ambiguous reasoning turns. |
| `claude-sonnet-5-5` | Capable | Evidence-backed | Anthropic docs (`claude.com`) | Balanced conversational quality and cost (\$2/\$10 per 1M). | Higher cost than Economy models for simple triage. |
| `gemini-4-hydrogen` | Capable | Evidence-backed | Google AI (`ai.google.dev`) | Fast everyday assistant with 1M context and adjustable thinking. | 4,096-token floor required before implicit caching activates. |
| `mistral-small-latest` | Capable | Provisional | Mistral AI (`mistral.ai`) | Unified instruct/reasoning MoE with configurable effort. | Less third-party conversational Arena data gathered yet. |
| `gpt-6-luna` | Economy | Evidence-backed | OpenAI docs (`openai.com`) | Built for high-volume, fast, low-cost conversational turns. | Lower depth on complex open-ended reasoning. |
| `claude-haiku-5-5` | Economy | Evidence-backed | Anthropic docs (`claude.com`) | \$0.10/\$0.50 (`<=100K`) delivers fast, cheap chat responses. | Price jumps 5x if conversation context exceeds 100K tokens. |
| `openai/gpt-oss-120b` | Economy | Provisional | Groq / OpenAI OSS docs | ~500 tok/s latency and low cost (\$0.33/\$0.71) for open-weight chat. | 131K context cap vs. 1M on proprietary peers. |

---

### 2. Classification & Extraction (`classification_extraction`)

| Model ID | Proposed Tier | Status | Supporting Source | Reasoning | Limitations |
| --- | --- | --- | --- | --- | --- |
| `claude-opus-5-5` | Frontier | Evidence-backed | Anthropic docs (`claude.com`) | Frontier instruction following for complex multi-label schemas. | \$4/\$20 per 1M is severe financial overkill for routine classification. |
| `gemini-4-carbon` | Frontier | Evidence-backed | Google AI (`ai.google.dev`) | High accuracy on multimodal/complex extraction. | Paid tier and \$4/\$20 cost are unnecessary for simple tagging. |
| `gpt-6.3-astra` | Frontier | Evidence-backed | OpenAI docs (`openai.com`) | Strong structured outputs and schema adherence. | \$8/\$40 per 1M is 80x costlier than Economy classifiers. |
| `gpt-6.1-terra` | Capable | Evidence-backed | OpenAI docs (`openai.com`) | Built for structured outputs and visual document extraction. | Priced above Economy models for plain text-only tagging. |
| `mistral-small-latest` | Capable | Provisional | Mistral AI (`mistral.ai`) | Strong JSON/instruct precision with multimodal input. | Needs schema-adherence verification on noisy PDFs. |
| `gemini-3.5-flash-lite` | Economy | Evidence-backed | Google AI (`ai.google.dev`) | Explicitly built for document parsing and structured extraction; \$0.30/\$2.50. | Output/thinking tokens (\$2.50/1M) cost more than pure Economy peers. |
| `gpt-6-luna` | Economy | Evidence-backed | OpenAI docs (`openai.com`) | \$0.10/\$0.50 ideal for high-volume classification and entity extraction. | May struggle with deeply nested schema edge cases without few-shot examples. |
| `claude-haiku-5-5` | Economy | Evidence-backed | Anthropic docs (`claude.com`) | Low cost (`<=100K`) and strong instruction following for tagging/routing. | Monitor prompt size so context stays under the 100K cliff. |
| `deepseek-flash` | Economy | Evidence-backed | DeepSeek API docs | \$0.15–\$0.30 input, JSON mode, and vision support for extraction. | Off-peak savings depend on UTC scheduling; no Batch API. |
| `openai/gpt-oss-20b` | Economy | Provisional | Groq / OpenAI OSS docs | \$0.17/\$0.36 at ~1,000 tok/s for fast classification. | Smaller active parameter count (3.6B) needs evals on ambiguous labels. |
| `ministral-8b-latest` | Economy | Provisional | Mistral AI docs | \$0.15/\$0.15 symmetric pricing suited to high-frequency labeling. | Edge model capacity ceiling on complex multi-label taxonomies. |
| `ministral-3b-latest` | Economy | Pending research | Mistral AI docs | Ultra-cheap (\$0.10/\$0.10); needs task-specific F1 benchmark evidence. | Highest risk of schema/format drift on complex extraction. |

---

### 3. Summarisation (`summarisation`)

| Model ID | Proposed Tier | Status | Supporting Source | Reasoning | Limitations |
| --- | --- | --- | --- | --- | --- |
| `gemini-4-carbon` | Frontier | Evidence-backed | Google AI (`ai.google.dev`) | 1M native context + multimodal audio/video/document synthesis. | High cost (\$4/\$20) if summarising short articles. |
| `claude-opus-5-5` | Frontier | Evidence-backed | Anthropic docs (`claude.com`) | High faithfulness on long legal/technical documents (1M context). | Expensive for bulk digest pipelines. |
| `gemini-4-hydrogen` | Capable | Evidence-backed | Google AI (`ai.google.dev`) | 1M context at \$1.50/\$7.50 with flat pricing across full context. | Implicit cache floor (4,096 tokens) applies to repeated system prefixes. |
| `gpt-6.2-sol` | Capable | Evidence-backed | OpenAI docs (`openai.com`) | Reliable long-document synthesis up to 272K before cliff. | Whole-request price doubles above 272K input tokens. |
| `deepseek-v4-pro` | Capable | Provisional | DeepSeek / OpenRouter | 1M context + strong retrieval at \$0.66–\$1.32 input. | No dedicated Batch API for overnight digest queues (use off-peak UTC). |
| `gpt-6-luna` | Economy | Evidence-backed | OpenAI docs (`openai.com`) | Explicitly targeted at bulk summaries (\$0.10/\$0.50). | Less nuance on subtle contradiction detection across long docs. |
| `gemini-3.5-flash-lite` | Economy | Evidence-backed | Google AI (`ai.google.dev`) | 1M context and 50% Batch discount for bulk document digests. | Explicit caching charges hourly storage (\$1.00/1M/hr). |
| `deepseek-flash` | Economy | Provisional | DeepSeek API docs | 1M context at \$0.15–\$0.30 input; very cheap cached reads. | Requires off-peak scheduling for lowest cost. |

---

### 4. Code Generation (`code_generation`)

| Model ID | Proposed Tier | Status | Supporting Source | Reasoning | Limitations |
| --- | --- | --- | --- | --- | --- |
| `claude-opus-5-5` | Frontier | Evidence-backed | SWE-bench Pro (~89.9%), Multilingual (~93.9%) | Top-tier multi-file refactoring and complex debugging. | \$4/\$20 per 1M makes it pricey for boilerplate autocomplete. |
| `gpt-6.3-astra` | Frontier | Evidence-backed | Terminal-Bench 4.1, Vals Index (`openai.com`) | Leading end-to-end coding and architectural reasoning. | \$8/\$40 per 1M; high reasoning effort increases output token spend. |
| `gemini-4-carbon` | Frontier | Evidence-backed | Google AI / AA Index | Deep repository analysis and security-sensitive code review. | Slower/pricier than Hydrogen or Flash-Lite for single-file edits. |
| `claude-sonnet-5-5` | Capable | Evidence-backed | Terminal-Bench 4.0 (~70.6%), Anthropic | Standard developer workhorse balancing patch quality and cost. | Trails Opus 5.5 on hardest multi-file autonomous bug hunts. |
| `gpt-6.2-sol` | Capable | Evidence-backed | OpenAI docs / OSWorld 2.0 | Strong everyday bug-fixing and code generation (\$2/\$10). | Crosses 272K pricing cliff if entire large repos are stuffed into prompt. |
| `deepseek-v4-pro` | Capable | Evidence-backed | DeepSeek / LLM benchmarks | Strong open/API coding performance at \$1.32/\$3.96 peak. | No vision input for UI screenshot-to-code workflows. |
| `gemini-4-neon` | Capable | Evidence-backed | Google AI (`ai.google.dev`) | Positioned specifically for complex software engineering at \$3/\$15. | Default `xhigh` thinking effort can inflate output token bills. |
| `mistral-large-latest` | Capable | Provisional | DeepSWE / Terminal-Bench (`mistral.ai`) | Strong enterprise coding at \$0.70/\$2.10 with 1M context. | Less third-party SWE-bench Pro verification than Claude/OpenAI. |
| `gemini-3.5-flash-lite` | Economy | Evidence-backed | LiveCodeBench (~79.0%), SWE-bench Verified (~75.0%) | Fast single-file code generation and test scaffolding (\$0.30/\$2.50). | Drops to ~54% on harder SWE-bench Pro tasks. |
| `claude-haiku-5-5` | Economy | Evidence-backed | Terminal-Bench 4.0 (~39.2%) | Effective for fast code search, grep subagents, and simple edits. | Needs high effort or escalation for multi-file logic changes. |

---

### 5. RAG / Q&A (`rag_qa`)

| Model ID | Proposed Tier | Status | Supporting Source | Reasoning | Limitations |
| --- | --- | --- | --- | --- | --- |
| `gemini-4-carbon` | Frontier | Evidence-backed | Google AI (`ai.google.dev`) | 1M native multimodal context + strong citation/grounding reasoning. | High per-token cost if retrieved chunks are large and uncached. |
| `claude-opus-5-5` | Frontier | Evidence-backed | Anthropic docs (`claude.com`) | High groundedness and low hallucination on dense technical corpora. | \$0.20/1M cache read still higher than Capable/Economy options. |
| `gemini-4-hydrogen` | Capable | Evidence-backed | Google AI (`ai.google.dev`) | 1M context, flat pricing, \$0.075/1M implicit cache read. | Requires `>= 4,096` input tokens to trigger implicit caching. |
| `claude-sonnet-5-5` | Capable | Evidence-backed | Anthropic docs (`claude.com`) | 512-token cache floor + \$0.10/1M cache read works well for reusable KB prefixes. | \$10/1M output makes verbose RAG answers costly. |
| `deepseek-v4-pro` | Capable | Evidence-backed | DeepSeek / SimpleQA evaluations | Strong SimpleQA retrieval accuracy with 1M context and \$0.022–\$0.044 cache hits. | Off-peak discount schedule may not match synchronous user Q&A hours. |
| `gpt-6.2-sol` | Capable | Evidence-backed | OpenAI docs (`openai.com`) | Strong grounded Q&A up to 272K with \$0.10/1M cached reads. | 272K cliff penalizes oversized retrieved context bundles. |
| `deepseek-flash` | Economy | Provisional | DeepSeek API docs | 1M context and \$0.003–\$0.006/1M cache hits for repetitive corpus prefixes. | Grounding fidelity on conflicting sources requires eval verification. |
| `gpt-6-luna` | Economy | Provisional | OpenAI docs (`openai.com`) | \$0.01/1M cached reads keep high-QPS FAQ RAG very inexpensive. | Needs strict prompt grounding to prevent subtle hallucinations. |
| `openai/gpt-oss-120b` | Economy | Provisional | Groq / OpenAI OSS docs | Fast 500 tok/s RAG synthesis for `<= 131K` token chunks. | 131K context limit prevents stuffing massive multi-document corpora. |

---

### 6. Agentic / Multi-Step Workflows (`agentic_multi_step`)

| Model ID | Proposed Tier | Status | Supporting Source | Reasoning | Limitations |
| --- | --- | --- | --- | --- | --- |
| `claude-opus-5-5` | Frontier | Evidence-backed | SWE-bench Pro (~89.9%), Anthropic | Built specifically for long-horizon agentic execution with adaptive thinking. | High multi-turn token accumulation; requires prompt caching to control cost. |
| `gpt-6.3-astra` | Frontier | Evidence-backed | Terminal-Bench 4.1, Vals Index | Flagship tool-use, planning, and computer-use agent reliability. | High cost per step; watch `reasoning_effort` token expansion. |
| `gemini-4-carbon` | Frontier | Evidence-backed | Google AI (`ai.google.dev`) | Deep multi-step verification, tool use, and computer use. | Implicit caching recomputes trailing 2,050 tokens when turns add `< 2,050` tokens. |
| `claude-sonnet-5-5` | Capable | Evidence-backed | Terminal-Bench 4.0 (~70.6%) | Strong cost/reliability ratio for bounded agentic loops and coding subagents. | Needs escalation to Opus 5.5 for ambiguous, high-risk multi-hour runs. |
| `gpt-6.2-sol` | Capable | Evidence-backed | OSWorld 2.0, OpenAI docs | Strong everyday agentic tool-calling at 1/4th Astra's price. | Keep agent state under 272K tokens to avoid 2x input cliff. |
| `gemini-4-neon` | Capable | Evidence-backed | Google AI (`ai.google.dev`) | `xhigh` default thinking effort suited to structured multi-step science/code agents. | High thinking-token volume can raise output cost. |
| `mistral-large-latest` | Capable | Provisional | Mistral AI (`mistral.ai`) | Explicitly positioned for agentic workflows with \$0.70/\$2.10 pricing. | Requires tool-calling reliability checks vs. Claude/GPT-6 on complex harnesses. |
| `gemini-4-hydrogen` | Capable | Provisional | Google AI (`ai.google.dev`) | Fast agentic execution (\$1.50/\$7.50) suited to mid-complexity loops. | Less headroom on adversarial recovery than Neon/Carbon. |
| `claude-haiku-5-5` | Economy | Evidence-backed | Anthropic / developer testing | Ideal as a subagent router or file-search worker inside larger agent graphs. | Not recommended as sole planner for open-ended multi-step tasks (`39.2%` Terminal-Bench). |
| `qwen/qwen3.8-27b` | Pending research | Pending research | Groq model catalog | Preview open-weight model at ~450 tok/s. | Preview status; lacks caching and sufficient independent agentic benchmark data. |

---

## Key Research Takeaways for Future Engine Design (Day 2)

1. **Task-specific routing beats single-model downgrades:** `claude-haiku-5-5` and `gemini-3.5-flash-lite` are strong `Economy` choices for classification, summarisation, and subagent search, but are risky as primary planners for `agentic_multi_step` workloads.
2. **Hidden token & threshold traps:**
   - **OpenAI 272K cliff:** Exceeding 272K input tokens doubles the entire request's input cost.
   - **Anthropic Haiku 5.5 100K cliff:** Exceeding 100K input tokens multiplies Haiku 5.5 rates by `5x`.
   - **Gemini 4 trailing window:** Short multi-turn agent loops adding `< 2,050` tokens per turn miss full implicit caching benefits.
   - **Groq non-stacking:** Batch and caching discounts cannot be stacked on Groq.
   - **DeepSeek off-peak scheduling:** DeepSeek lacks a Batch API; savings require UTC off-peak scheduling.
   - **Provisional safeguard & Milestone 3 consumption:** Optimization modules (`src/lib/engine/strategies/downgrade.ts`, `routing.ts`, `optimization.ts`) consume only `"verified"` placements (`evidence_backed` + confirmed `maxOutputTokens`) in the primary optimized plan while preserving `"provisional"` models as separate exploratory upside.
