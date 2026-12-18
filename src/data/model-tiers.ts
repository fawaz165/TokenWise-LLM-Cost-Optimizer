import type { ModelTaskPlacement } from "@/types/recommendation";
import type { TaskType } from "@/types/workload";

/**
 * Task-specific model quality placements traced directly to MODEL_TIERS.md
 * (verified 2026-12-18). Entries marked `pending_research` are intentionally
 * excluded from automated downgrade recommendations until verified.
 */
export const MODEL_TASK_PLACEMENTS: readonly ModelTaskPlacement[] = [
  // =========================================================================
  // 1. Chat (chat)
  // =========================================================================
  {
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    taskType: "chat",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning:
      "Top conversational nuance, multimodal support, and tool use.",
    limitations: "High token cost ($8/$40 per 1M) for routine support chat.",
    tradeOffs: "Retains flagship conversational depth at highest spend.",
    migrationConsiderations:
      "Audit prompt formatting and reasoning_effort defaults if migrating between providers.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-opus-5-5",
    taskType: "chat",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic docs (claude.com)",
    reasoning:
      "Strong instruction adherence and long-horizon context handling.",
    limitations: "Overkill latency and cost for short-turn FAQ chat.",
    tradeOffs: "Frontier conversational tone with lower input/output rates than GPT-6.3 Astra.",
    migrationConsiderations:
      "Validate system-prompt tone and Anthropic tool-use schema differences.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-carbon",
    taskType: "chat",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI / AA Intelligence Index",
    reasoning: "Leading general intelligence and multimodal conversation.",
    limitations: "Paid tier required; 65,536 synchronous max output limit.",
    tradeOffs: "Frontier reasoning depth with flat 1,048,576-token context pricing.",
    migrationConsiderations:
      "Adjust safety settings and verify multi-turn implicit cache window (>2,050 tokens).",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.2-sol",
    taskType: "chat",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning: "Explicitly positioned as OpenAI's everyday production workhorse.",
    limitations: "Less headroom on highly ambiguous reasoning turns; 272K cliff.",
    tradeOffs: "Lower cost than Frontier while keeping OpenAI API compatibility.",
    migrationConsiderations:
      "Run side-by-side evals on ambiguous multi-turn edge cases.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-sonnet-5-5",
    taskType: "chat",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic docs (claude.com)",
    reasoning: "Balanced conversational quality and cost ($2/$10 per 1M).",
    limitations: "Higher cost than Economy models for simple triage.",
    tradeOffs: "Strong instruction following at half the price of Claude Opus 5.5.",
    migrationConsiderations:
      "Verify adaptive thinking effort and tool-call formatting on existing evals.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-hydrogen",
    taskType: "chat",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning:
      "Fast everyday assistant with 1,048,576 unified context and adjustable thinking.",
    limitations: "4,096-token floor required before implicit caching activates.",
    tradeOffs: "Competitive Capable pricing with flat long-context rates.",
    migrationConsiderations:
      "Test thinking budget settings so output token counts do not spike.",
  },
  {
    providerId: "mistral",
    modelId: "mistral-small-latest",
    taskType: "chat",
    tier: "capable",
    evidenceStatus: "provisional",
    supportingSource: "Mistral AI (mistral.ai)",
    reasoning:
      "Unified instruct/reasoning MoE with configurable effort at $0.15/$0.60.",
    limitations:
      "Less third-party conversational Arena data; maxOutputTokens unverified in official docs.",
    tradeOffs: "Very low cost for a Capable placement, but provisional evidence.",
    migrationConsiderations:
      "Verify conversational tone and output length bounds on a golden chat dataset.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6-luna",
    taskType: "chat",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning:
      "Built for high-volume, fast, low-cost conversational turns ($0.10/$0.50).",
    limitations: "Lower depth on complex open-ended reasoning; 272K cliff.",
    tradeOffs: "Substantial savings over Frontier/Capable tiers on bounded support chat.",
    migrationConsiderations:
      "Test fallback/escalation rules for nuanced user complaints.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-haiku-5-5",
    taskType: "chat",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic docs (claude.com)",
    reasoning:
      "$0.10/$0.50 (<=100K) delivers fast, low-cost chat responses.",
    limitations: "Rates jump 5x ($0.50/$2.50) if prompt context exceeds 100K tokens.",
    tradeOffs: "Same base price as GPT-6 Luna below 100K with 512-token cache floor.",
    migrationConsiderations:
      "Monitor prompt growth so multi-turn history stays <= 100,000 tokens.",
  },
  {
    providerId: "groq",
    modelId: "openai/gpt-oss-120b",
    taskType: "chat",
    tier: "economy",
    evidenceStatus: "provisional",
    supportingSource: "Groq / OpenAI OSS docs",
    reasoning:
      "~500 tok/s latency and low cost ($0.33/$0.71) for open-weight chat.",
    limitations: "131,072 context cap vs. 1M+ on proprietary peers.",
    tradeOffs: "Fast hosted open-weight inference, provisional conversational parity.",
    migrationConsiderations:
      "Verify Harmony/tool-call compatibility and TPM rate limits on Groq.",
  },

  // =========================================================================
  // 2. Classification & Extraction (classification_extraction)
  // =========================================================================
  {
    providerId: "anthropic",
    modelId: "claude-opus-5-5",
    taskType: "classification_extraction",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic docs (claude.com)",
    reasoning:
      "Frontier instruction adherence for highly ambiguous multi-label schemas.",
    limitations: "$4/$20 per 1M is excessive for routine tagging.",
    tradeOffs: "Maximum schema precision at Frontier cost.",
    migrationConsiderations:
      "Evaluate downgrading to Capable or Economy unless complex edge-case ambiguity requires Frontier.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-carbon",
    taskType: "classification_extraction",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning: "Frontier structured extraction across multimodal inputs.",
    limitations: "Paid tier required; $4/$20 cost unnecessary for plain text tagging.",
    tradeOffs: "Strong multimodal grounding with higher per-token spend.",
    migrationConsiderations:
      "Use structured JSON schema enforcement when evaluating lighter tiers.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    taskType: "classification_extraction",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning: "Frontier structured outputs and complex extraction.",
    limitations: "$8/$40 per 1M is 80x costlier than Economy classifiers.",
    tradeOffs: "Highest reliability without cost optimization.",
    migrationConsiderations:
      "Benchmark accuracy on a 200-sample classification set before switching to Economy.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.1-terra",
    taskType: "classification_extraction",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning: "Built for structured outputs and visual document extraction.",
    limitations: "Priced above Economy models for plain text-only tagging.",
    tradeOffs: "Strong JSON reliability at $1/$5 per 1M.",
    migrationConsiderations:
      "Validate strict JSON schema adherence against existing prompts.",
  },
  {
    providerId: "mistral",
    modelId: "mistral-small-latest",
    taskType: "classification_extraction",
    tier: "capable",
    evidenceStatus: "provisional",
    supportingSource: "Mistral AI (mistral.ai)",
    reasoning: "Strong JSON/instruct precision with multimodal input.",
    limitations:
      "Needs schema-adherence verification on noisy PDFs; maxOutputTokens unverified.",
    tradeOffs: "Aggressive Capable pricing ($0.15/$0.60) with provisional evidence.",
    migrationConsiderations:
      "Validate JSON parse failure rate on malformed user documents.",
  },
  {
    providerId: "google",
    modelId: "gemini-3.5-flash-lite",
    taskType: "classification_extraction",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning:
      "Explicitly built for document parsing and structured extraction ($0.30/$2.50).",
    limitations: "Output/thinking tokens ($2.50/1M) cost more than pure Economy peers.",
    tradeOffs: "Strong extraction speed and quality; watch output token spend.",
    migrationConsiderations:
      "Set minimal reasoning effort to keep output tokens compact.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6-luna",
    taskType: "classification_extraction",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning:
      "$0.10/$0.50 ideal for high-volume classification and entity extraction.",
    limitations: "May need few-shot examples on deeply nested schemas.",
    tradeOffs: "Very high savings vs. Frontier with minimal format drift on clear taxonomies.",
    migrationConsiderations:
      "Use JSON Schema / structured outputs and verify F1 on minority classes.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-haiku-5-5",
    taskType: "classification_extraction",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic docs (claude.com)",
    reasoning:
      "Low cost (<=100K) and strong instruction following for tagging/routing.",
    limitations: "Monitor prompt size so context stays under the 100K cliff.",
    tradeOffs: "Strong Economy instruction adherence; 5x cliff above 100K tokens.",
    migrationConsiderations:
      "Verify label precision on edge-case classes before full rollout.",
  },
  {
    providerId: "deepseek",
    modelId: "deepseek-flash",
    taskType: "classification_extraction",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "DeepSeek API docs",
    reasoning: "$0.15-$0.30 input, JSON mode, and vision support for extraction.",
    limitations: "Off-peak savings require UTC scheduling; no Batch API.",
    tradeOffs: "Strong 1M-context Economy extractor; Peak rates sit above GPT-6 Luna.",
    migrationConsiderations:
      "Verify data-residency requirements and JSON mode reliability.",
  },
  {
    providerId: "groq",
    modelId: "openai/gpt-oss-20b",
    taskType: "classification_extraction",
    tier: "economy",
    evidenceStatus: "provisional",
    supportingSource: "Groq / OpenAI OSS docs",
    reasoning: "$0.17/$0.36 at ~1,000 tok/s for ultra-fast classification.",
    limitations: "Smaller active parameters (3.6B) need evals on ambiguous labels.",
    tradeOffs: "Ultra-low latency open-weight classification; higher risk on nuance.",
    migrationConsiderations:
      "Validate label F1 score and 131K context limit before switching.",
  },
  {
    providerId: "mistral",
    modelId: "ministral-8b-latest",
    taskType: "classification_extraction",
    tier: "economy",
    evidenceStatus: "provisional",
    supportingSource: "Mistral AI docs",
    reasoning: "$0.15/$0.15 symmetric pricing suited to high-frequency labeling.",
    limitations:
      "Edge model capacity ceiling on complex multi-label taxonomies; maxOutputTokens unverified.",
    tradeOffs: "Very cheap output pricing for verbose JSON extractions.",
    migrationConsiderations:
      "Test strictly on representative multi-label edge cases.",
  },
  {
    providerId: "mistral",
    modelId: "ministral-3b-latest",
    taskType: "classification_extraction",
    tier: "economy",
    evidenceStatus: "pending_research",
    supportingSource: "Mistral AI docs",
    reasoning: "Ultra-cheap ($0.10/$0.10); needs task-specific F1 benchmark evidence.",
    limitations: "Highest risk of schema/format drift; pending research.",
    tradeOffs: "Excluded from automated recommendations until F1 evidence is verified.",
    migrationConsiderations: "Do not auto-recommend without custom eval benchmark.",
  },

  // =========================================================================
  // 3. Summarisation (summarisation)
  // =========================================================================
  {
    providerId: "google",
    modelId: "gemini-4-carbon",
    taskType: "summarisation",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning:
      "1,048,576 native context + multimodal audio/video/document synthesis.",
    limitations: "High cost ($4/$20) if summarising short articles.",
    tradeOffs: "Frontier faithfulness on sprawling multimodal inputs.",
    migrationConsiderations:
      "Check 65,536 synchronous output limit for massive digest generation.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-opus-5-5",
    taskType: "summarisation",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic docs (claude.com)",
    reasoning: "High faithfulness on long legal/technical documents (1M context).",
    limitations: "Expensive for bulk digest pipelines.",
    tradeOffs: "Frontier nuance and synthesis precision at $4/$20 per 1M.",
    migrationConsiderations:
      "Evaluate faithfulness/omission rate when moving digests to Capable tiers.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-hydrogen",
    taskType: "summarisation",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning:
      "1,048,576 context at $1.50/$7.50 with flat pricing across full context.",
    limitations: "Implicit cache floor (4,096 tokens) applies to repeated prefixes.",
    tradeOffs: "Avoids OpenAI's 272K context cliff on long documents.",
    migrationConsiderations:
      "Verify summary conciseness and thinking token overhead.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.2-sol",
    taskType: "summarisation",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning: "Reliable long-document synthesis up to 272K before cliff.",
    limitations: "Whole-request price doubles above 272K input tokens.",
    tradeOffs: "Strong Capable synthesis under 272K; expensive past the cliff.",
    migrationConsiderations:
      "Chunk documents below 272K input tokens to avoid 2x pricing.",
  },
  {
    providerId: "deepseek",
    modelId: "deepseek-v4-pro",
    taskType: "summarisation",
    tier: "capable",
    evidenceStatus: "provisional",
    supportingSource: "DeepSeek / OpenRouter",
    reasoning: "1M context + strong retrieval at $0.66-$1.32 input.",
    limitations: "No dedicated Batch API for overnight digest queues.",
    tradeOffs: "Strong long-context Capable economics; provisional summary evals.",
    migrationConsiderations:
      "Verify data residency and hallucination checks on long technical docs.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6-luna",
    taskType: "summarisation",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning: "Explicitly targeted at bulk summaries ($0.10/$0.50).",
    limitations: "Less nuance on subtle contradiction detection across long docs.",
    tradeOffs: "Large cost drop vs. Frontier for straightforward single-doc summaries.",
    migrationConsiderations:
      "Audit factual accuracy on multi-speaker transcripts or legal clauses.",
  },
  {
    providerId: "google",
    modelId: "gemini-3.5-flash-lite",
    taskType: "summarisation",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning: "1M context and 50% Batch discount for bulk document digests.",
    limitations: "Explicit caching charges hourly storage ($1.00/1M/hr).",
    tradeOffs: "Fast long-context Economy summariser; output costs $2.50/1M.",
    migrationConsiderations:
      "Test summary length controls and factual faithfulness.",
  },
  {
    providerId: "deepseek",
    modelId: "deepseek-flash",
    taskType: "summarisation",
    tier: "economy",
    evidenceStatus: "provisional",
    supportingSource: "DeepSeek API docs",
    reasoning: "1M context at $0.15-$0.30 input; very cheap cached reads.",
    limitations: "Requires off-peak UTC scheduling for lowest cost.",
    tradeOffs: "Low cost for 1M-token digests; provisional summary parity.",
    migrationConsiderations:
      "Check compliance/residency and run human evaluation on sample digests.",
  },

  // =========================================================================
  // 4. Code Generation (code_generation)
  // =========================================================================
  {
    providerId: "anthropic",
    modelId: "claude-opus-5-5",
    taskType: "code_generation",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "SWE-bench Pro (~89.9%), Multilingual (~93.9%)",
    reasoning: "Top-tier multi-file refactoring and complex debugging.",
    limitations: "$4/$20 per 1M makes it pricey for boilerplate autocomplete.",
    tradeOffs: "Highest SWE-bench coding reliability at half GPT-6.3 Astra's rate.",
    migrationConsiderations:
      "Keep for complex architecture/debugging; test Sonnet 5.5 for routine PRs.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    taskType: "code_generation",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Terminal-Bench 4.1, Vals Index (openai.com)",
    reasoning: "Leading end-to-end coding and architectural reasoning.",
    limitations: "$8/$40 per 1M; high reasoning effort increases output token spend.",
    tradeOffs: "Flagship reasoning depth at highest price point.",
    migrationConsiderations:
      "Compare pass@1 on internal repo benchmarks when testing alternatives.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-carbon",
    taskType: "code_generation",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI / AA Intelligence Index",
    reasoning: "Deep repository analysis and security-sensitive code review.",
    limitations: "Slower/pricier than Hydrogen or Flash-Lite for single-file edits.",
    tradeOffs: "Unified 1,048,576 context without >200K price cliff.",
    migrationConsiderations:
      "Check synchronous 65,536 output cap and thinking budget.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-sonnet-5-5",
    taskType: "code_generation",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Terminal-Bench 4.0 (~70.6%), Anthropic",
    reasoning: "Standard developer workhorse balancing patch quality and cost.",
    limitations: "Trails Opus 5.5 on hardest multi-file autonomous bug hunts.",
    tradeOffs: "50% cheaper than Claude Opus 5.5 for everyday coding and PR review.",
    migrationConsiderations:
      "Validate pass rate on complex multi-file refactors before switching.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.2-sol",
    taskType: "code_generation",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs / OSWorld 2.0",
    reasoning: "Strong everyday bug-fixing and code generation ($2/$10).",
    limitations: "Crosses 272K pricing cliff if entire large repos are stuffed in.",
    tradeOffs: "75% cheaper than GPT-6.3 Astra with strong tool/coding capability.",
    migrationConsiderations:
      "Keep repo context under 272K tokens and run unit-test eval suite.",
  },
  {
    providerId: "deepseek",
    modelId: "deepseek-v4-pro",
    taskType: "code_generation",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "DeepSeek / LLM coding benchmarks",
    reasoning: "Strong open/API coding performance at $1.32/$3.96 Peak.",
    limitations: "No vision input for UI screenshot-to-code workflows.",
    tradeOffs: "Major savings vs. proprietary Capable coders; lacks multimodal vision.",
    migrationConsiderations:
      "Confirm code-only text workflows and security/data-residency policies.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-neon",
    taskType: "code_generation",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning: "Positioned for complex software engineering at $3/$15.",
    limitations: "Default xhigh thinking effort can inflate output token bills.",
    tradeOffs: "Deep coding reasoning; pricier than Sonnet 5.5 / Sol.",
    migrationConsiderations:
      "Tune thinking effort level so generated thinking tokens stay bounded.",
  },
  {
    providerId: "mistral",
    modelId: "mistral-large-latest",
    taskType: "code_generation",
    tier: "capable",
    evidenceStatus: "provisional",
    supportingSource: "DeepSWE / Terminal-Bench (mistral.ai)",
    reasoning: "Strong enterprise coding at $0.70/$2.10 with 1M context.",
    limitations:
      "Less third-party SWE-bench Pro verification; maxOutputTokens unverified.",
    tradeOffs: "Very competitive price for 1M coding context; provisional benchmark depth.",
    migrationConsiderations:
      "Verify diff formatting, tool calling, and output lengths on repo evals.",
  },
  {
    providerId: "google",
    modelId: "gemini-3.5-flash-lite",
    taskType: "code_generation",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "LiveCodeBench (~79.0%), SWE-bench Verified (~75.0%)",
    reasoning:
      "Fast single-file code generation and test scaffolding ($0.30/$2.50).",
    limitations: "Drops to ~54% on harder SWE-bench Pro multi-file tasks.",
    tradeOffs: "Strong Economy coding speed; weaker on sprawling multi-file debugging.",
    migrationConsiderations:
      "Restrict to scoped single-file generation, tests, or lint autofixes.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-haiku-5-5",
    taskType: "code_generation",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "Terminal-Bench 4.0 (~39.2%)",
    reasoning:
      "Effective for fast code search, grep subagents, and simple edits.",
    limitations: "Needs escalation for multi-file logic; 5x cliff above 100K.",
    tradeOffs: "Ultra-cheap code search/autocomplete; significant drop on hard patches.",
    migrationConsiderations:
      "Use only for narrow edits/subagents and keep prompts <= 100K tokens.",
  },

  // =========================================================================
  // 5. RAG / Q&A (rag_qa)
  // =========================================================================
  {
    providerId: "google",
    modelId: "gemini-4-carbon",
    taskType: "rag_qa",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning:
      "1,048,576 native multimodal context + strong citation/grounding reasoning.",
    limitations: "High per-token cost if retrieved chunks are large and uncached.",
    tradeOffs: "Frontier groundedness across large multi-modal corpora.",
    migrationConsiderations:
      "Ensure repeated KB context clears 4,096 tokens for implicit caching.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-opus-5-5",
    taskType: "rag_qa",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic docs (claude.com)",
    reasoning: "High groundedness and low hallucination on dense technical corpora.",
    limitations: "$0.20/1M cache read still higher than Capable/Economy options.",
    tradeOffs: "Frontier citation accuracy on conflicting technical sources.",
    migrationConsiderations:
      "Evaluate citation faithfulness if downgrading to Sonnet 5.5 or Hydrogen.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-hydrogen",
    taskType: "rag_qa",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning:
      "1,048,576 context, flat pricing, $0.075/1M implicit cache read.",
    limitations: "Requires >= 4,096 input tokens to trigger implicit caching.",
    tradeOffs: "Strong long-context RAG economics without >200K cliffs.",
    migrationConsiderations:
      "Test abstention behavior when retrieved context lacks the answer.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-sonnet-5-5",
    taskType: "rag_qa",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic docs (claude.com)",
    reasoning:
      "512-token cache floor + $0.10/1M cache read fits reusable KB prefixes.",
    limitations: "$10/1M output makes verbose RAG answers costly.",
    tradeOffs: "Reliable citation behavior at half Opus 5.5's cost.",
    migrationConsiderations:
      "Keep answers concise and benchmark hallucination rate on edge queries.",
  },
  {
    providerId: "deepseek",
    modelId: "deepseek-v4-pro",
    taskType: "rag_qa",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "DeepSeek / SimpleQA evaluations",
    reasoning:
      "Strong SimpleQA retrieval accuracy with 1M context and low cache hits.",
    limitations: "Off-peak discount schedule may not match live user Q&A hours.",
    tradeOffs: "Lower Peak price than Western Capable models; check compliance.",
    migrationConsiderations:
      "Evaluate groundedness and data-governance policies.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.2-sol",
    taskType: "rag_qa",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning: "Strong grounded Q&A up to 272K with $0.10/1M cached reads.",
    limitations: "272K cliff penalizes oversized retrieved context bundles.",
    tradeOffs: "Solid RAG accuracy while staying <= 272K input tokens.",
    migrationConsiderations:
      "Bound top-K retrieval chunks so prompts stay under 272K tokens.",
  },
  {
    providerId: "deepseek",
    modelId: "deepseek-flash",
    taskType: "rag_qa",
    tier: "economy",
    evidenceStatus: "provisional",
    supportingSource: "DeepSeek API docs",
    reasoning:
      "1M context and very low cache hits for repetitive corpus prefixes.",
    limitations: "Grounding fidelity on conflicting sources requires eval checks.",
    tradeOffs: "Substantial RAG cost savings; provisional faithfulness parity.",
    migrationConsiderations:
      "Add strict citation checks and abstention evals.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6-luna",
    taskType: "rag_qa",
    tier: "economy",
    evidenceStatus: "provisional",
    supportingSource: "OpenAI docs (openai.com)",
    reasoning: "$0.10/$0.50 keeps high-QPS FAQ RAG very inexpensive.",
    limitations: "Needs strict prompt grounding to prevent subtle hallucinations.",
    tradeOffs: "Drastic cost reduction; higher hallucination risk on multi-hop synthesis.",
    migrationConsiderations:
      "Best suited to single-fact FAQ retrieval with explicit citation prompts.",
  },
  {
    providerId: "groq",
    modelId: "openai/gpt-oss-120b",
    taskType: "rag_qa",
    tier: "economy",
    evidenceStatus: "provisional",
    supportingSource: "Groq / OpenAI OSS docs",
    reasoning: "Fast ~500 tok/s RAG synthesis for <= 131K token chunks.",
    limitations: "131,072 context limit prevents stuffing massive multi-doc corpora.",
    tradeOffs: "Fast open-weight RAG; incompatible above 131K combined tokens.",
    migrationConsiderations:
      "Ensure chunking + response stays strictly <= 131,072 tokens.",
  },

  // =========================================================================
  // 6. Agentic / Multi-Step Workflows (agentic_multi_step)
  // =========================================================================
  {
    providerId: "anthropic",
    modelId: "claude-opus-5-5",
    taskType: "agentic_multi_step",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "SWE-bench Pro (~89.9%), Anthropic",
    reasoning:
      "Built for long-horizon agentic execution with adaptive thinking.",
    limitations: "High multi-turn token accumulation; requires caching to control spend.",
    tradeOffs: "Industry-leading agent reliability at half GPT-6.3 Astra's rate.",
    migrationConsiderations:
      "Test tool-recovery and long-horizon planning benchmarks.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    taskType: "agentic_multi_step",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Terminal-Bench 4.1, Vals Index",
    reasoning: "Flagship tool-use, planning, and computer-use agent reliability.",
    limitations: "High cost per step; watch reasoning_effort token expansion.",
    tradeOffs: "Maximum Frontier planning depth at highest baseline spend.",
    migrationConsiderations:
      "Evaluate step-completion rate before switching high-stakes agents.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-carbon",
    taskType: "agentic_multi_step",
    tier: "frontier",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning: "Deep multi-step verification, tool use, and computer use.",
    limitations: "Implicit caching recomputes trailing 2,050 tokens on small turns.",
    tradeOffs: "Strong Frontier agent performance without >200K cliffs.",
    migrationConsiderations:
      "Validate function-calling retries and 65,536 sync output limits.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-sonnet-5-5",
    taskType: "agentic_multi_step",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Terminal-Bench 4.0 (~70.6%)",
    reasoning:
      "Strong cost/reliability ratio for bounded agentic loops and subagents.",
    limitations: "Escalate to Opus 5.5 for ambiguous, high-risk multi-hour runs.",
    tradeOffs: "50% cost cut vs. Opus 5.5 with moderate reduction on open-ended loops.",
    migrationConsiderations:
      "Measure end-to-end task success rate across multi-step tool harnesses.",
  },
  {
    providerId: "openai",
    modelId: "gpt-6.2-sol",
    taskType: "agentic_multi_step",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "OSWorld 2.0, OpenAI docs",
    reasoning: "Strong everyday agentic tool-calling at 1/4th Astra's price.",
    limitations: "Keep agent state <= 272K tokens to avoid 2x input cliff.",
    tradeOffs: "75% savings vs. GPT-6.3 Astra on bounded tool workflows.",
    migrationConsiderations:
      "Prune or summarize agent history before hitting 272K tokens.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-neon",
    taskType: "agentic_multi_step",
    tier: "capable",
    evidenceStatus: "evidence_backed",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning:
      "xhigh default thinking effort suited to structured science/code agents.",
    limitations: "High thinking-token volume can raise output cost.",
    tradeOffs: "Deep verification capability; slightly costlier than Sonnet 5.5 / Sol.",
    migrationConsiderations:
      "Bound thinking effort so multi-turn output tokens stay predictable.",
  },
  {
    providerId: "mistral",
    modelId: "mistral-large-latest",
    taskType: "agentic_multi_step",
    tier: "capable",
    evidenceStatus: "provisional",
    supportingSource: "Mistral AI (mistral.ai)",
    reasoning: "Explicitly positioned for agentic workflows at $0.70/$2.10.",
    limitations:
      "Requires tool-calling reliability checks vs. Claude/GPT-6; maxOutputTokens unverified.",
    tradeOffs: "Major cost reduction for Capable agents; provisional harness parity.",
    migrationConsiderations:
      "Run full agent harness regression tests before production rollout.",
  },
  {
    providerId: "google",
    modelId: "gemini-4-hydrogen",
    taskType: "agentic_multi_step",
    tier: "capable",
    evidenceStatus: "provisional",
    supportingSource: "Google AI (ai.google.dev)",
    reasoning: "Fast agentic execution ($1.50/$7.50) suited to mid-complexity loops.",
    limitations: "Less headroom on adversarial recovery than Neon/Carbon.",
    tradeOffs: "Fast Capable agent throughput; provisional complex-loop resilience.",
    migrationConsiderations:
      "Restrict to deterministic, well-typed tool sequences.",
  },
  {
    providerId: "anthropic",
    modelId: "claude-haiku-5-5",
    taskType: "agentic_multi_step",
    tier: "economy",
    evidenceStatus: "evidence_backed",
    supportingSource: "Anthropic / developer testing (Terminal-Bench 39.2%)",
    reasoning:
      "Ideal as a subagent router or file-search worker inside larger agent graphs.",
    limitations:
      "Not recommended as sole planner for open-ended multi-step tasks; 5x cliff >100K.",
    tradeOffs: "95%+ savings over Frontier planners, but high failure risk on complex planning.",
    migrationConsiderations:
      "Only select if workload is a narrow subagent/router step and <= 100K tokens.",
  },
  {
    providerId: "groq",
    modelId: "qwen/qwen3.8-27b",
    taskType: "agentic_multi_step",
    tier: "economy",
    evidenceStatus: "pending_research",
    supportingSource: "Groq model catalog",
    reasoning: "Preview open-weight model at ~450 tok/s.",
    limitations:
      "Preview status; lacks caching and sufficient independent agentic benchmark data.",
    tradeOffs: "Excluded from recommendations until GA & benchmark evidence verified.",
    migrationConsiderations: "Pending research — do not deploy to production.",
  },
] as const;

export function getPlacementsForTask(
  taskType: TaskType,
): readonly ModelTaskPlacement[] {
  return MODEL_TASK_PLACEMENTS.filter((item) => item.taskType === taskType);
}

export function getModelTaskPlacement(
  providerId: string,
  modelId: string,
  taskType: TaskType,
): ModelTaskPlacement | undefined {
  return MODEL_TASK_PLACEMENTS.find(
    (item) =>
      item.providerId === providerId &&
      item.modelId === modelId &&
      item.taskType === taskType,
  );
}
