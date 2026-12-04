import type { Contracts, Market, MarketClient, Offer } from './types.ts';

/**
 * Offline stand-in used when EMPIYA_API_BASE_URL is unset.
 * Addresses match the 16 November 2026 baseline deployment. They are not a live read.
 */
const contracts: Contracts = {
  chain_id: 11155111,
  empiya_p2p: '0x76E69285D4dED0E5959F219014D4a64fc612d9Be',
  empiya_payments: '0x10C38D531d6C93E16ABc2f34b091a8E07B77C0de',
  usdt: '0x2A51b5d05bbbDAB5A5746ed35C1A7708f7ADe6eD',
  usdt_decimals: 6,
  source: 'fixture',
  note: 'Bundled baseline addresses. Set EMPIYA_API_BASE_URL to read the running app. Reference rates are not an on-chain oracle.',
};

const markets: Market[] = [
  {
    name: 'Zambia',
    iso2: 'ZM',
    iso3: 'ZMB',
    currency: { code: 'ZMW', name: 'Zambian Kwacha', symbol: 'K' },
    networks: [
      { name: 'MTN MoMo', slug: 'mtn-momo-zmb', pawapay_provider: 'MTN_MOMO_ZMB' },
      { name: 'Airtel Money', slug: 'airtel-money-zmb', pawapay_provider: 'AIRTEL_OAPI_ZMB' },
      { name: 'Zamtel Kwacha', slug: 'zamtel-kwacha-zmb', pawapay_provider: 'ZAMTEL_ZMB' },
    ],
  },
];

const offers: Offer[] = [
  {
    kind: 'sell_usdt',
    id: 'fixture-usdt-1',
    currency: 'ZMW',
    usdt_amount: '10.000000',
    fiat_amount: '275.00',
    unit_price: '27.500000',
    status: 'open',
    seller_address: null,
  },
  {
    kind: 'sell_momo',
    id: 'fixture-momo-1',
    currency: 'ZMW',
    usdt_amount: '20.000000',
    fiat_amount: '540.00',
    unit_price: '27.000000',
    status: 'open',
  },
];

export class FixtureMarketClient implements MarketClient {
  listOffers(): Promise<Offer[]> {
    return Promise.resolve(offers.map(offer => ({ ...offer })));
  }

  markets(): Promise<Market[]> {
    return Promise.resolve(markets);
  }

  contracts(): Promise<Contracts> {
    return Promise.resolve({ ...contracts });
  }
}
