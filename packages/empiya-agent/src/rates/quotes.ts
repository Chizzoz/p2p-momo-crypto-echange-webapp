import { divideRound, formatDecimal, multiplyRound, parseDecimal, roundDecimal } from '../decimal.ts';
import { RateEngine } from './engine.ts';
import type { ReferenceRate } from './types.ts';

export type QuoteDirection = 'pay_with_usdt' | 'buy_usdt';

export type Quote = {
  id: string;
  direction: QuoteDirection;
  currency: string;
  specified: 'usdt' | 'fiat';
  rate: string;
  usdt_amount: string;
  fiat_amount: string;
  as_of: string;
  expires_at: string;
  validated: boolean;
  degraded: boolean;
  reference_only: true;
  sources: ReferenceRate['sources'];
};

const DEFAULT_TTL_MS = 60_000;

export class QuoteService {
  private readonly quotes = new Map<string, Quote>();
  private readonly ttlMs: number;
  private readonly now: () => Date;
  private readonly id: () => string;

  constructor(
    private readonly rates: RateEngine,
    options: { ttlMs?: number; now?: () => Date; id?: () => string } = {},
  ) {
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.now = options.now ?? (() => new Date());
    this.id = options.id ?? (() => crypto.randomUUID());
  }

  async create(input: {
    direction: QuoteDirection;
    currency: string;
    usdtAmount?: string;
    fiatAmount?: string;
  }): Promise<Quote> {
    if (input.direction !== 'pay_with_usdt' && input.direction !== 'buy_usdt') {
      throw new Error('direction must be pay_with_usdt or buy_usdt.');
    }

    const hasUsdt = input.usdtAmount !== undefined && input.usdtAmount !== '';
    const hasFiat = input.fiatAmount !== undefined && input.fiatAmount !== '';
    if (hasUsdt === hasFiat) {
      throw new Error('Provide exactly one of usdt_amount or fiat_amount.');
    }

    const reference = await this.rates.reference(input.currency);
    const rate = parseDecimal(reference.fiat_per_usdt);
    const specified = hasUsdt ? 'usdt' : 'fiat';
    const usdt = hasUsdt
      ? roundDecimal(parseDecimal(input.usdtAmount as string), 6)
      : roundDecimal(divideRound(parseDecimal(input.fiatAmount as string), rate), 6);
    const fiat = hasUsdt
      ? roundDecimal(multiplyRound(usdt, rate), 2)
      : roundDecimal(parseDecimal(input.fiatAmount as string), 2);

    if (usdt <= 0n || fiat <= 0n) {
      throw new Error('Quote amounts must be greater than zero.');
    }

    const now = this.now();
    const quote: Quote = {
      id: this.id(),
      direction: input.direction,
      currency: reference.currency,
      specified,
      rate: reference.fiat_per_usdt,
      usdt_amount: formatDecimal(usdt, 6),
      fiat_amount: formatDecimal(fiat, 2),
      as_of: reference.as_of,
      expires_at: new Date(now.getTime() + this.ttlMs).toISOString(),
      validated: reference.validated,
      degraded: reference.degraded,
      reference_only: true,
      sources: reference.sources,
    };

    this.quotes.set(quote.id, quote);
    return quote;
  }

  /** Returns the quote, or null once it has expired. Expired quotes are dropped. */
  get(id: string): Quote | null {
    const quote = this.quotes.get(id);
    if (!quote) {
      return null;
    }

    if (Date.parse(quote.expires_at) <= this.now().getTime()) {
      this.quotes.delete(id);
      return null;
    }

    return quote;
  }
}
