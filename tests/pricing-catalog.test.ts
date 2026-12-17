import { describe, expect, it } from "vitest";
import { PRICING_MODELS, PRICING_PROVIDERS } from "@/data/pricing-catalog";
import {
  getAllModels,
  getCalculationReadyModels,
  getModelById,
  getModelsByProvider,
  getProviderById,
  getProviders,
  isValidProviderId,
  isValidProviderModelPair,
} from "@/lib/pricing/catalog";

const REQUIRED_PROVIDERS = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
] as const;

describe("Pricing catalog integrity", () => {
  it("contains all 6 required providers with unique IDs and valid official URLs", () => {
    const providers = getProviders();
    const ids = providers.map((p) => p.id);

    expect(new Set(ids).size).toBe(providers.length);
    for (const requiredId of REQUIRED_PROVIDERS) {
      expect(ids).toContain(requiredId);
    }

    for (const provider of providers) {
      expect(provider.officialPricingUrl).toMatch(/^https:\/\//);
      expect(provider.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("contains at least 18 calculation-ready models with unique (providerId, modelId) pairs", () => {
    const models = getAllModels();
    const readyModels = getCalculationReadyModels();

    expect(readyModels.length).toBeGreaterThanOrEqual(18);
    expect(models.length).toBe(PRICING_MODELS.length);

    const compositeKeys = models.map((m) => `${m.providerId}:${m.modelId}`);
    expect(new Set(compositeKeys).size).toBe(models.length);
  });

  it("links every model to a declared provider and enforces positive USD pricing", () => {
    const providerIds = new Set(PRICING_PROVIDERS.map((p) => p.id));

    for (const model of PRICING_MODELS) {
      expect(providerIds.has(model.providerId)).toBe(true);
      expect(model.currency).toBe("USD");
      expect(model.sourceUrl).toMatch(/^https:\/\//);
      expect(model.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isFinite(model.inputPer1M)).toBe(true);
      expect(Number.isFinite(model.outputPer1M)).toBe(true);
      expect(model.inputPer1M).toBeGreaterThan(0);
      expect(model.outputPer1M).toBeGreaterThan(0);
      expect(Number.isSafeInteger(model.contextWindowTokens)).toBe(true);
      expect(model.contextWindowTokens).toBeGreaterThan(0);
    }
  });

  it("never disguises unsupported or unverified cache/batch prices as zero", () => {
    for (const model of PRICING_MODELS) {
      if (model.cacheSupport === "supported") {
        expect(model.cachedInputReadPer1M).not.toBeNull();
        expect(model.cachedInputReadPer1M!).toBeGreaterThan(0);
        expect(model.cachedInputReadPer1M!).toBeLessThan(model.inputPer1M);
      } else {
        expect(model.cachedInputReadPer1M).toBeNull();
      }

      if (model.batchSupport === "supported") {
        expect(model.batchInputPer1M).not.toBeNull();
        expect(model.batchOutputPer1M).not.toBeNull();
        expect(model.batchInputPer1M!).toBeGreaterThan(0);
        expect(model.batchOutputPer1M!).toBeGreaterThan(0);
        expect(model.batchInputPer1M!).toBeLessThanOrEqual(model.inputPer1M);
        expect(model.batchOutputPer1M!).toBeLessThanOrEqual(model.outputPer1M);
      } else {
        expect(model.batchInputPer1M).toBeNull();
        expect(model.batchOutputPer1M).toBeNull();
      }
    }
  });

  it("provides consistent provider/model lookup helpers", () => {
    expect(isValidProviderId("openai")).toBe(true);
    expect(isValidProviderId("unknown-provider")).toBe(false);

    expect(getProviderById("anthropic")?.displayName).toBe("Anthropic");
    expect(getProviderById("missing")).toBeUndefined();

    const openaiModels = getModelsByProvider("openai");
    expect(openaiModels.length).toBeGreaterThanOrEqual(3);
    expect(openaiModels.every((m) => m.providerId === "openai")).toBe(true);

    expect(isValidProviderModelPair("anthropic", "claude-sonnet-5-5")).toBe(
      true,
    );
    expect(isValidProviderModelPair("openai", "claude-sonnet-5-5")).toBe(false);
    expect(getModelById("deepseek", "deepseek-flash")?.displayName).toBe(
      "DeepSeek V4.1 Flash",
    );
  });

  it("does not apply future-dated Gemini 4 cache-write charges before 2027-01-12 and matches audited Groq rates", () => {
    for (const geminiId of [
      "gemini-4-carbon",
      "gemini-4-neon",
      "gemini-4-hydrogen",
    ]) {
      const entry = getModelById("google", geminiId);
      expect(entry).toBeDefined();
      expect(entry?.cacheWrite?.shortTtlPer1M ?? null).toBeNull();
    }

    const oss120b = getModelById("groq", "openai/gpt-oss-120b");
    expect(oss120b?.inputPer1M).toBe(0.33);
    expect(oss120b?.outputPer1M).toBe(0.71);
    expect(oss120b?.cachedInputReadPer1M).toBe(0.17);
    expect(oss120b?.batchStacksWithCache).toBe(false);

    const oss20b = getModelById("groq", "openai/gpt-oss-20b");
    expect(oss20b?.inputPer1M).toBe(0.17);
    expect(oss20b?.outputPer1M).toBe(0.36);
    expect(oss20b?.cachedInputReadPer1M).toBe(0.09);
  });
});
