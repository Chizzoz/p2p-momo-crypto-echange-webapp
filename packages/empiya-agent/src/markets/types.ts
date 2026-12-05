export type OfferKind = 'sell_usdt' | 'sell_momo';

export type Offer = {
  kind: OfferKind;
  id: string;
  currency: string;
  usdt_amount: string;
  fiat_amount: string;
  /** Local currency units for 1 USDT. */
  unit_price: string;
  status: string;
  seller_address?: string | null;
};

export type MarketNetwork = {
  name: string;
  slug: string;
  pawapay_provider: string | null;
};

export type Market = {
  name: string;
  iso2: string;
  iso3: string;
  currency: { code: string; name: string; symbol: string } | null;
  networks: MarketNetwork[];
};

export type Contracts = {
  chain_id: number;
  empiya_p2p: string | null;
  empiya_payments: string | null;
  usdt: string | null;
  usdt_decimals: number;
  source: 'app' | 'fixture';
  note: string;
};

export type MarketClient = {
  listOffers(): Promise<Offer[]>;
  markets(): Promise<Market[]>;
  contracts(): Promise<Contracts>;
};
