import type { RateReading } from './types.ts';

export function decimalString(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toFixed(8);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+(\.\d+)?$/.test(trimmed)) {
      throw new Error('Rate value is not a decimal');
    }
    if (trimmed.split('.')[1] && trimmed.split('.')[1].length > 8) {
      return Number(trimmed).toFixed(8);
    }
    const [whole, fraction = ''] = trimmed.split('.');
    return `${whole}.${fraction.padEnd(8, '0')}`;
  }

  throw new Error('Rate value is missing');
}

export function parseCoinGeckoUsdtUsd(body: unknown, fetchedAt: Date): RateReading {
  const usd = (body as { tether?: { usd?: unknown } })?.tether?.usd;
  return {
    provider: 'coingecko',
    kind: 'usdt_usd',
    currency: 'USD',
    value: decimalString(usd),
    observedAt: fetchedAt.toISOString(),
  };
}

export function parseCoinbaseUsdtUsd(body: unknown, fetchedAt: Date): RateReading {
  const amount = (body as { data?: { amount?: unknown } })?.data?.amount;
  return {
    provider: 'coinbase',
    kind: 'usdt_usd',
    currency: 'USD',
    value: decimalString(amount),
    observedAt: fetchedAt.toISOString(),
  };
}

export function parseOpenErApi(body: unknown, currency: string): RateReading {
  const payload = body as {
    result?: string;
    time_last_update_unix?: number;
    rates?: Record<string, unknown>;
  };
  if (payload.result !== 'success' || !payload.time_last_update_unix) {
    throw new Error('open.er-api did not return a success payload');
  }

  const rate = payload.rates?.[currency.toUpperCase()];
  if (rate === undefined) {
    throw new Error(`open.er-api has no ${currency} rate`);
  }

  return {
    provider: 'open-er-api',
    kind: 'usd_fiat',
    currency: currency.toUpperCase(),
    value: decimalString(rate),
    observedAt: new Date(payload.time_last_update_unix * 1000).toISOString(),
  };
}

export function parseFawazUsd(body: unknown, currency: string): RateReading {
  const payload = body as { date?: string; usd?: Record<string, unknown> };
  if (!payload.date || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
    throw new Error('currency-api payload has no date');
  }

  const rate = payload.usd?.[currency.toLowerCase()];
  if (rate === undefined) {
    throw new Error(`currency-api has no ${currency} rate`);
  }

  return {
    provider: 'fawazahmed0',
    kind: 'usd_fiat',
    currency: currency.toUpperCase(),
    value: decimalString(rate),
    observedAt: `${payload.date}T00:00:00.000Z`,
  };
}
