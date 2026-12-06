import type { AgentProposal, ProposalStore, StoredProposal } from './store.ts';

export class AgentApi implements ProposalStore {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async save(proposal: AgentProposal): Promise<StoredProposal> {
    const response = await this.request('/api/agent/v1/proposals', {
      method: 'POST',
      body: JSON.stringify({ proposal }),
    });
    if (response.status === 409) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(body.message || 'Idempotency key was already used for a different proposal.');
    }
    if (!response.ok) {
      throw new Error(`POST /api/agent/v1/proposals returned ${response.status}`);
    }
    return (await response.json()) as StoredProposal;
  }

  async find(id: string): Promise<AgentProposal | null> {
    const response = await this.request(`/api/agent/v1/proposals/${id}`, { method: 'GET' });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`GET /api/agent/v1/proposals/${id} returned ${response.status}`);
    }
    const body = (await response.json()) as { proposal: AgentProposal };
    return body.proposal;
  }

  async prepareListing(input: {
    kind: 'sell_momo' | 'sell_usdt';
    fiat_amount?: string;
    usdt_amount?: string;
    unit_price?: string;
  }): Promise<unknown> {
    const response = await this.request('/api/agent/v1/listing-proposals', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    if (!response.ok) {
      throw new Error(body.message || `POST /api/agent/v1/listing-proposals returned ${response.status}`);
    }
    return body;
  }

  async stuckSettlements(): Promise<unknown> {
    const response = await this.request('/api/agent/v1/settlements/stuck', { method: 'GET' });
    if (!response.ok) {
      throw new Error(`GET /api/agent/v1/settlements/stuck returned ${response.status}`);
    }
    return response.json();
  }

  async resolveEns(name: string): Promise<string | null> {
    const response = await this.request(`/api/agent/v1/ens?name=${encodeURIComponent(name)}`, {
      method: 'GET',
    });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json().catch(() => ({}))) as { address?: unknown };
    return typeof body.address === 'string' ? body.address : null;
  }

  async tradeStatus(subject: 'pay' | 'listing', id: string): Promise<unknown> {
    const path = subject === 'pay' ? `/api/agent/v1/trades/pay/${id}` : `/api/agent/v1/trades/listings/${id}`;
    const response = await this.request(path, { method: 'GET' });
    if (response.status === 404) {
      throw new Error(`No ${subject} trade found for ${id}.`);
    }
    if (!response.ok) {
      throw new Error(`${path} returned ${response.status}`);
    }
    return response.json();
  }

  private request(path: string, init: { method: string; body?: string }): Promise<Response> {
    const url = new URL(path, this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`);
    return this.fetchImpl(url, {
      method: init.method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body,
      signal: AbortSignal.timeout(8000),
    });
  }
}
