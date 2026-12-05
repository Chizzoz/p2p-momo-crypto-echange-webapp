import type { Contracts, Market, MarketClient, Offer } from './types.ts';

export class HttpMarketClient implements MarketClient {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  listOffers(): Promise<Offer[]> {
    return this.get<{ offers: Offer[] }>('/api/agent/v1/offers').then(body => body.offers);
  }

  markets(): Promise<Market[]> {
    return this.get<{ markets: Market[] }>('/api/agent/v1/markets').then(body => body.markets);
  }

  contracts(): Promise<Contracts> {
    return this.get<Contracts>('/api/agent/v1/contracts');
  }

  private async get<T>(path: string): Promise<T> {
    const url = new URL(path, this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`);
    const response = await this.fetchImpl(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      throw new Error(`${path} returned ${response.status}`);
    }
    return response.json() as Promise<T>;
  }
}
