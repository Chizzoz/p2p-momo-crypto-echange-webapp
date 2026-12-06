import {
  parseCoinbaseUsdtUsd,
  parseCoinGeckoUsdtUsd,
  parseFawazUsd,
  parseOpenErApi,
} from './parse.ts';
import type { RateSource } from './types.ts';

// Provider quotas are recorded in packages/empiya-agent/README.md.
// CoinGecko keyless is a few calls per minute. Coinbase caps a keyed user
// at 10,000 requests per hour. open.er-api expects at most one call an hour.
// The jsDelivr currency file has no request quota. None of these calls send a key.
const COINGECKO_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=usd';
const COINBASE_URL = 'https://api.coinbase.com/v2/prices/USDT-USD/spot';
const OPEN_ER_API_URL = 'https://open.er-api.com/v6/latest/USD';
const FAWAZ_URL =
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json';

async function readJson(response: Response, provider: string): Promise<unknown> {
  if (!response.ok) {
    throw new Error(`${provider} returned ${response.status}`);
  }
  return response.json();
}

export function coinGeckoSource(fetchImpl: typeof fetch = fetch): RateSource {
  return {
    name: 'coingecko',
    kind: 'usdt_usd',
    async fetch(_currency, now) {
      const response = await fetchImpl(COINGECKO_URL, { signal: AbortSignal.timeout(8000) });
      return parseCoinGeckoUsdtUsd(await readJson(response, 'coingecko'), now);
    },
  };
}

export function coinbaseSource(fetchImpl: typeof fetch = fetch): RateSource {
  return {
    name: 'coinbase',
    kind: 'usdt_usd',
    async fetch(_currency, now) {
      const response = await fetchImpl(COINBASE_URL, { signal: AbortSignal.timeout(8000) });
      return parseCoinbaseUsdtUsd(await readJson(response, 'coinbase'), now);
    },
  };
}

export function openErApiSource(fetchImpl: typeof fetch = fetch): RateSource {
  return {
    name: 'open-er-api',
    kind: 'usd_fiat',
    async fetch(currency) {
      const response = await fetchImpl(OPEN_ER_API_URL, { signal: AbortSignal.timeout(8000) });
      return parseOpenErApi(await readJson(response, 'open-er-api'), currency);
    },
  };
}

export function fawazSource(fetchImpl: typeof fetch = fetch): RateSource {
  return {
    name: 'fawazahmed0',
    kind: 'usd_fiat',
    async fetch(currency) {
      const response = await fetchImpl(FAWAZ_URL, { signal: AbortSignal.timeout(8000) });
      return parseFawazUsd(await readJson(response, 'fawazahmed0'), currency);
    },
  };
}

export function defaultRateSources(fetchImpl: typeof fetch = fetch): {
  cryptoSources: RateSource[];
  fiatSources: RateSource[];
} {
  return {
    cryptoSources: [coinGeckoSource(fetchImpl), coinbaseSource(fetchImpl)],
    fiatSources: [openErApiSource(fetchImpl), fawazSource(fetchImpl)],
  };
}
