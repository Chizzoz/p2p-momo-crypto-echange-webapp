export type RateKind = 'usdt_usd' | 'usd_fiat';

export type RateReading = {
  provider: string;
  kind: RateKind;
  currency: string;
  /** Non-negative decimal string. USDT per USD, or local currency per USD. */
  value: string;
  /** ISO-8601 time the provider's figure refers to, not when we stored it. */
  observedAt: string;
};

export type RateSource = {
  name: string;
  kind: RateKind;
  fetch(currency: string, now: Date): Promise<RateReading>;
};

export type SourceReport = {
  provider: string;
  kind: RateKind;
  used: boolean;
  value?: string;
  observed_at?: string;
  reason?: string;
};

export type ReferenceRate = {
  currency: string;
  /** Local currency units for 1 USDT. */
  fiat_per_usdt: string;
  usdt_usd: string;
  /** Local currency units for 1 USD. `1` when currency is USD. */
  usd_fiat: string;
  as_of: string;
  /** True only when both sources for every leg agreed inside tolerance. */
  validated: boolean;
  /** True when a leg failed over to a single surviving source. */
  degraded: boolean;
  reference_only: true;
  sources: SourceReport[];
};

export class RateError extends Error {
  readonly reports: SourceReport[];

  constructor(
    message: string,
    readonly code: 'unavailable' | 'disagreement' | 'invalid',
    reports: SourceReport[] = [],
  ) {
    super(message);
    this.name = 'RateError';
    this.reports = reports;
  }
}
