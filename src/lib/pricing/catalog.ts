import { PRICING_MODELS, PRICING_PROVIDERS } from "@/data/pricing-catalog";
import type {
  ModelPricingEntry,
  PricingProvider,
  ProviderId,
} from "@/types/pricing";

export function getProviders(): readonly PricingProvider[] {
  return PRICING_PROVIDERS;
}

export function getProviderById(
  providerId: string,
): PricingProvider | undefined {
  return PRICING_PROVIDERS.find((provider) => provider.id === providerId);
}

export function getAllModels(): readonly ModelPricingEntry[] {
  return PRICING_MODELS;
}

export function getCalculationReadyModels(): readonly ModelPricingEntry[] {
  return PRICING_MODELS.filter((model) => model.calculationReady);
}

export function getModelsByProvider(
  providerId: ProviderId | string,
): readonly ModelPricingEntry[] {
  return PRICING_MODELS.filter((model) => model.providerId === providerId);
}

export function getModelById(
  providerId: string,
  modelId: string,
): ModelPricingEntry | undefined {
  return PRICING_MODELS.find(
    (model) =>
      model.providerId === providerId && model.modelId === modelId,
  );
}

export function isValidProviderId(providerId: string): providerId is ProviderId {
  return PRICING_PROVIDERS.some((provider) => provider.id === providerId);
}

export function isValidProviderModelPair(
  providerId: string,
  modelId: string,
): boolean {
  return getModelById(providerId, modelId) !== undefined;
}
