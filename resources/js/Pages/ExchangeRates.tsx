import React from 'react';
import ReferenceRates, { RatePair } from '@/Components/ReferenceRates';
import MarketingLayout from '@/Layouts/MarketingLayout';
import useTypedPage from '@/Hooks/useTypedPage';

function ExchangeRatesContent() {
  const page = useTypedPage();
  const referenceRates = (page.props.reference_rates as {
    fetched_at: string | null;
    pairs: RatePair[];
  }) || { fetched_at: null, pairs: [] };

  return (
    <section className="relative overflow-hidden py-14 sm:py-20">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        aria-hidden="true"
      >
        <div className="absolute -left-20 top-0 h-64 w-64 rounded-full bg-mint/70 blur-3xl" />
        <div className="absolute right-0 top-10 h-72 w-72 rounded-full bg-accent/25 blur-3xl" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <p className="font-display text-sm font-semibold uppercase tracking-[0.18em] text-emerald">
          Reference prices
        </p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Exchange rates
        </h1>
        <p className="mt-3 max-w-2xl text-ink-muted">
          What 1 USDT is worth in the local currencies we settle. A listing can
          ask for a different rate. Pick a pair to see how the reference price
          has moved.
        </p>
        <div className="mt-10">
          <ReferenceRates
            fetchedAt={referenceRates.fetched_at}
            pairs={referenceRates.pairs || []}
          />
        </div>
      </div>
    </section>
  );
}

export default function ExchangeRates() {
  return (
    <MarketingLayout title="Exchange rates">
      <ExchangeRatesContent />
    </MarketingLayout>
  );
}
