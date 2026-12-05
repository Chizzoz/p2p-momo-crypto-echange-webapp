import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RateEngine } from './engine.ts';
import { QuoteService } from './quotes.ts';
import {
  parseCoinbaseUsdtUsd,
  parseCoinGeckoUsdtUsd,
  parseFawazUsd,
  parseOpenErApi,
} from './parse.ts';
import type { RateSource } from './types.ts';
import { RateError } from './types.ts';

const clock = { value: new Date('2026-12-04T12:00:00.000Z') };
const now = () => clock.value;

function source(
  name: string,
  kind: 'usdt_usd' | 'usd_fiat',
  value: string | (() => string),
  observedAt?: () => string,
): RateSource {
  return {
    name,
    kind,
    fetch: async currency => ({
      provider: name,
      kind,
      currency: kind === 'usdt_usd' ? 'USD' : currency,
      value: typeof value === 'function' ? value() : value,
      observedAt: observedAt ? observedAt() : now().toISOString(),
    }),
  };
}

function failing(name: string, kind: 'usdt_usd' | 'usd_fiat'): RateSource {
  return {
    name,
    kind,
    fetch: async () => {
      throw new Error(`${name} down`);
    },
  };
}

function engine(overrides: Partial<ConstructorParameters<typeof RateEngine>[0]> = {}) {
  return new RateEngine({
    cryptoSources: [source('crypto-a', 'usdt_usd', '1'), source('crypto-b', 'usdt_usd', '1.001')],
    fiatSources: [source('fiat-a', 'usd_fiat', '27'), source('fiat-b', 'usd_fiat', '27.20')],
    cryptoMaxAgeMs: 5 * 60 * 1000,
    fiatMaxAgeMs: 50 * 60 * 60 * 1000,
    toleranceBps: 150,
    now,
    ...overrides,
  });
}

describe('reference rate', () => {
  it('crosses agreeing sources into fiat per USDT and marks the rate validated', async () => {
    const rate = await engine().reference('zmw');

    assert.equal(rate.currency, 'ZMW');
    assert.equal(rate.fiat_per_usdt, '27.00000000');
    assert.equal(rate.validated, true);
    assert.equal(rate.degraded, false);
    assert.equal(rate.reference_only, true);
    assert.equal(rate.sources.filter(row => row.used).length, 4);
  });

  it('refuses sources that disagree beyond the tolerance', async () => {
    const rates = engine({
      fiatSources: [source('fiat-a', 'usd_fiat', '27'), source('fiat-b', 'usd_fiat', '30')],
    });

    await assert.rejects(() => rates.reference('ZMW'), (error: unknown) => {
      assert.ok(error instanceof RateError);
      assert.equal(error.code, 'disagreement');
      return true;
    });
  });

  it('fails over to the surviving source and marks the rate degraded', async () => {
    const rate = await engine({
      fiatSources: [failing('fiat-a', 'usd_fiat'), source('fiat-b', 'usd_fiat', '27')],
    }).reference('ZMW');

    assert.equal(rate.degraded, true);
    assert.equal(rate.validated, false);
    assert.equal(rate.fiat_per_usdt, '27.00000000');
    assert.equal(rate.sources.find(row => row.provider === 'fiat-b')?.reason, 'failover');
  });

  it('fails when a leg has no usable source', async () => {
    await assert.rejects(
      () =>
        engine({
          cryptoSources: [failing('crypto-a', 'usdt_usd'), failing('crypto-b', 'usdt_usd')],
        }).reference('ZMW'),
      (error: unknown) => error instanceof RateError && error.code === 'unavailable',
    );
  });

  it('ignores a stale reading and uses the fresh one', async () => {
    const rate = await engine({
      cryptoMaxAgeMs: 60_000,
      cryptoSources: [
        source('crypto-a', 'usdt_usd', '1', () => '2026-12-04T10:00:00.000Z'),
        source('crypto-b', 'usdt_usd', '1.001'),
      ],
    }).reference('ZMW');

    assert.equal(rate.degraded, true);
    assert.equal(rate.usdt_usd, '1.00100000');
    assert.equal(rate.sources.find(row => row.provider === 'crypto-a')?.reason, 'stale');
  });

  it('rejects a USDT/USD print outside the peg band even if sources agree', async () => {
    await assert.rejects(
      () =>
        engine({
          cryptoSources: [source('crypto-a', 'usdt_usd', '0.50'), source('crypto-b', 'usdt_usd', '0.50')],
        }).reference('ZMW'),
      (error: unknown) => error instanceof RateError && error.code === 'invalid',
    );
  });

  it('prices USD from the USDT leg without calling FX sources', async () => {
    let fiatCalls = 0;
    const rate = await engine({
      fiatSources: [
        {
          name: 'should-not-run',
          kind: 'usd_fiat',
          fetch: async () => {
            fiatCalls += 1;
            throw new Error('FX should not be called for USD');
          },
        },
      ],
    }).reference('USD');

    assert.equal(fiatCalls, 0);
    assert.equal(rate.usd_fiat, '1.00000000');
    assert.equal(rate.validated, true);
  });
});

describe('quotes', () => {
  it('sizes USDT from a fiat amount and expires the quote', async () => {
    const local = { value: new Date('2026-12-04T12:00:00.000Z') };
    const localNow = () => local.value;
    const quotes = new QuoteService(engine({ now: localNow }), {
      ttlMs: 60_000,
      now: localNow,
      id: () => 'quote-1',
    });
    const quote = await quotes.create({
      direction: 'pay_with_usdt',
      currency: 'ZMW',
      fiatAmount: '270',
    });

    assert.equal(quote.id, 'quote-1');
    assert.equal(quote.usdt_amount, '10.000000');
    assert.equal(quote.fiat_amount, '270.00');
    assert.equal(quote.rate, '27.00000000');
    assert.equal(quotes.get('quote-1')?.id, 'quote-1');

    local.value = new Date('2026-12-04T12:01:00.000Z');
    assert.equal(quotes.get('quote-1'), null);
  });

  it('sizes fiat from a USDT amount and rounds half up to 2 places', async () => {
    const quotes = new QuoteService(
      engine({
        cryptoSources: [source('crypto-a', 'usdt_usd', '1'), source('crypto-b', 'usdt_usd', '1')],
        fiatSources: [source('fiat-a', 'usd_fiat', '27.126'), source('fiat-b', 'usd_fiat', '27.126')],
      }),
      { now, id: () => 'quote-2' },
    );

    const quote = await quotes.create({
      direction: 'buy_usdt',
      currency: 'ZMW',
      usdtAmount: '1',
    });

    assert.equal(quote.fiat_amount, '27.13');
    assert.equal(quote.specified, 'usdt');
  });

  it('requires exactly one amount', async () => {
    const quotes = new QuoteService(engine(), { now });
    await assert.rejects(() =>
      quotes.create({ direction: 'pay_with_usdt', currency: 'ZMW', usdtAmount: '1', fiatAmount: '27' }),
    );
    await assert.rejects(() => quotes.create({ direction: 'pay_with_usdt', currency: 'ZMW' }));
  });
});

describe('provider payloads', () => {
  const fetchedAt = new Date('2026-12-04T12:00:00.000Z');

  it('parses the four reference-source payloads', () => {
    assert.equal(parseCoinGeckoUsdtUsd({ tether: { usd: 0.9998 } }, fetchedAt).value, '0.99980000');
    assert.equal(parseCoinbaseUsdtUsd({ data: { amount: '1.0001' } }, fetchedAt).value, '1.00010000');
    assert.equal(
      parseOpenErApi(
        { result: 'success', time_last_update_unix: 1764849600, rates: { ZMW: 27.15 } },
        'zmw',
      ).currency,
      'ZMW',
    );
    assert.equal(
      parseFawazUsd({ date: '2026-12-04', usd: { zmw: 27.2 } }, 'ZMW').observedAt,
      '2026-12-04T00:00:00.000Z',
    );
  });
});
