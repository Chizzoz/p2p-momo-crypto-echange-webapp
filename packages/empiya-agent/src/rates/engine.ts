import { absoluteBps, formatDecimal, multiplyRound, parseDecimal } from '../decimal.ts';
import {
  RateError,
  type RateKind,
  type RateReading,
  type RateSource,
  type ReferenceRate,
  type SourceReport,
} from './types.ts';

const DEFAULT_CRYPTO_MAX_AGE_MS = 5 * 60 * 1000;
const DEFAULT_FIAT_MAX_AGE_MS = 50 * 60 * 60 * 1000;
const DEFAULT_TOLERANCE_BPS = 150;
const USDT_USD_MIN = parseDecimal('0.95');
const USDT_USD_MAX = parseDecimal('1.05');

export type RateEngineOptions = {
  cryptoSources: RateSource[];
  fiatSources: RateSource[];
  cryptoMaxAgeMs?: number;
  fiatMaxAgeMs?: number;
  toleranceBps?: number;
  now?: () => Date;
};

type Leg = {
  value: bigint;
  validated: boolean;
  degraded: boolean;
  observedAt: string;
  reports: SourceReport[];
};

export class RateEngine {
  private readonly cryptoSources: RateSource[];
  private readonly fiatSources: RateSource[];
  private readonly cryptoMaxAgeMs: number;
  private readonly fiatMaxAgeMs: number;
  private readonly toleranceBps: number;
  private readonly now: () => Date;

  constructor(options: RateEngineOptions) {
    this.cryptoSources = options.cryptoSources;
    this.fiatSources = options.fiatSources;
    this.cryptoMaxAgeMs = options.cryptoMaxAgeMs ?? DEFAULT_CRYPTO_MAX_AGE_MS;
    this.fiatMaxAgeMs = options.fiatMaxAgeMs ?? DEFAULT_FIAT_MAX_AGE_MS;
    this.toleranceBps = options.toleranceBps ?? DEFAULT_TOLERANCE_BPS;
    this.now = options.now ?? (() => new Date());
  }

  async reference(currencyInput: string): Promise<ReferenceRate> {
    const currency = currencyInput.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new RateError(`Currency must be a 3-letter code.`, 'invalid');
    }

    const now = this.now();
    const crypto = await this.chooseLeg(
      this.cryptoSources,
      'usdt_usd',
      'USD',
      now,
      this.cryptoMaxAgeMs,
    );

    if (crypto.value < USDT_USD_MIN || crypto.value > USDT_USD_MAX) {
      throw new RateError(
        `USDT/USD ${formatDecimal(crypto.value, 8)} is outside 0.95–1.05, so no reference rate was produced.`,
        'invalid',
        crypto.reports,
      );
    }

    const fiat =
      currency === 'USD'
        ? this.identityFiat(now)
        : await this.chooseLeg(
            this.fiatSources,
            'usd_fiat',
            currency,
            now,
            this.fiatMaxAgeMs,
          );

    const cross = multiplyRound(crypto.value, fiat.value);
    if (cross <= 0n) {
      throw new RateError('Cross rate rounded to zero.', 'invalid', [
        ...crypto.reports,
        ...fiat.reports,
      ]);
    }

    return {
      currency,
      fiat_per_usdt: formatDecimal(cross, 8),
      usdt_usd: formatDecimal(crypto.value, 8),
      usd_fiat: formatDecimal(fiat.value, 8),
      as_of: earlier(crypto.observedAt, fiat.observedAt),
      validated: crypto.validated && fiat.validated,
      degraded: crypto.degraded || fiat.degraded,
      reference_only: true,
      sources: [...crypto.reports, ...fiat.reports],
    };
  }

  private identityFiat(now: Date): Leg {
    return {
      value: parseDecimal('1'),
      validated: true,
      degraded: false,
      observedAt: now.toISOString(),
      reports: [
        {
          provider: 'identity',
          kind: 'usd_fiat',
          used: true,
          value: '1',
          observed_at: now.toISOString(),
        },
      ],
    };
  }

  private async chooseLeg(
    sources: RateSource[],
    kind: RateKind,
    currency: string,
    now: Date,
    maxAgeMs: number,
  ): Promise<Leg> {
    const reports: SourceReport[] = [];
    const usable: Array<{ value: bigint; observedAt: string; index: number }> = [];

    const readings = await Promise.all(
      sources.map(async source => {
        try {
          return { reading: await source.fetch(currency, now) };
        } catch (error) {
          const message = error instanceof Error ? error.message : 'fetch failed';
          return { error: message, provider: source.name };
        }
      }),
    );

    readings.forEach((attempt, index) => {
      const provider = attempt.reading?.provider || attempt.provider || sources[index]?.name || 'unknown';
      if (!attempt.reading) {
        reports.push({
          provider,
          kind,
          used: false,
          reason: attempt.error || 'unavailable',
        });
        return;
      }

      const reading = attempt.reading;
      const rejection = rejectReading(reading, kind, currency, now, maxAgeMs);
      if (rejection) {
        reports.push({
          provider: reading.provider,
          kind,
          used: false,
          value: reading.value,
          observed_at: reading.observedAt,
          reason: rejection,
        });
        return;
      }

      usable.push({
        value: parseDecimal(reading.value),
        observedAt: reading.observedAt,
        index,
      });
      reports.push({
        provider: reading.provider,
        kind,
        used: false,
        value: reading.value,
        observed_at: reading.observedAt,
      });
    });

    if (usable.length === 0) {
      throw new RateError(
        `No usable ${kind} rate for ${currency}.`,
        'unavailable',
        reports,
      );
    }

    if (usable.length >= 2) {
      const [primary, secondary] = usable;
      const distance = absoluteBps(secondary.value, primary.value);
      if (distance > BigInt(this.toleranceBps)) {
        reports[primary.index].reason = 'disagreement';
        reports[secondary.index].reason = 'disagreement';
        throw new RateError(
          `${kind} sources disagree by ${distance.toString()} bps, above the ${this.toleranceBps} bps limit.`,
          'disagreement',
          reports,
        );
      }

      reports[primary.index].used = true;
      reports[secondary.index].used = true;
      return {
        value: primary.value,
        validated: true,
        degraded: false,
        observedAt: earlier(primary.observedAt, secondary.observedAt),
        reports,
      };
    }

    const only = usable[0];
    reports[only.index].used = true;
    reports[only.index].reason = 'failover';
    return {
      value: only.value,
      validated: false,
      degraded: true,
      observedAt: only.observedAt,
      reports,
    };
  }
}

function rejectReading(
  reading: RateReading,
  kind: RateKind,
  currency: string,
  now: Date,
  maxAgeMs: number,
): string | null {
  if (reading.kind !== kind) {
    return 'wrong kind';
  }
  if (reading.currency.toUpperCase() !== currency.toUpperCase()) {
    return 'wrong currency';
  }

  const observed = Date.parse(reading.observedAt);
  if (Number.isNaN(observed)) {
    return 'stale';
  }

  const age = now.getTime() - observed;
  if (age > maxAgeMs || age < -60_000) {
    return 'stale';
  }

  try {
    if (parseDecimal(reading.value) <= 0n) {
      return 'invalid';
    }
  } catch {
    return 'invalid';
  }

  return null;
}

function earlier(left: string, right: string): string {
  return Date.parse(left) <= Date.parse(right) ? left : right;
}
