import { PRICING_PROVIDERS } from "@/data/pricing-catalog";
import { getModelsByProvider } from "@/lib/pricing/catalog";
import { Badge } from "@/components/ui/Badge";

export function ProvidersSection() {
  return (
    <section
      id="providers"
      aria-labelledby="providers-heading"
      className="border-y border-slate-200/80 bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <Badge variant="neutral">Verified Rate-Card Coverage</Badge>
          <h2
            id="providers-heading"
            className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
          >
            Six provider ecosystems, normalized to USD per 1M tokens
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Pricing rules differ wildly across vendors—from context cliffs to
            non-stacking batch discounts. We preserve every provider&apos;s
            verified nuances as of 2026-12-17.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PRICING_PROVIDERS.map((provider) => {
            const models = getModelsByProvider(provider.id);
            return (
              <article
                key={provider.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-5 transition-colors hover:border-slate-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-semibold text-slate-900">
                      {provider.displayName}
                    </h3>
                    <span className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {models.length} {models.length === 1 ? "model" : "models"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium uppercase tracking-wider text-teal-700">
                    {provider.category === "hosted-open-weight"
                      ? "Hosted Open-Weight"
                      : "Commercial API"}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {provider.notes}
                  </p>
                </div>

                <div className="mt-4 border-t border-slate-200/80 pt-3 text-xs text-slate-500">
                  Verified {provider.verifiedAt}
                </div>
              </article>
            );
          })}
        </div>

        <p className="mt-6 text-xs text-slate-500">
          Independent pricing catalog maintained by Meterline. TokenWise claims
          no official partnerships, sponsorships, or endorsements with any model
          provider listed above.
        </p>
      </div>
    </section>
  );
}
