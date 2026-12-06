import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FixtureMarketClient } from '../markets/fixture.ts';
import type { Quote } from '../rates/quotes.ts';
import { SafetyGate, type AgentKey } from '../safety/gate.ts';
import { MemoryProposalStore } from '../safety/store.ts';
import { preparePayWithUsdt, requestBuy } from './prepareTools.ts';

const key: AgentKey = {
  id: 'demo',
  secret: 'secret-1',
  scopes: ['prepare_pay', 'prepare_buy', 'status'],
  maxUsdtPerAction: '50',
  maxUsdtPerDay: '200',
  allowlist: ['+260763456789'],
};

function quote(direction: Quote['direction'], overrides: Partial<Quote> = {}): Quote {
  return {
    id: 'quote-1',
    direction,
    currency: 'ZMW',
    specified: 'usdt',
    rate: '27.00000000',
    usdt_amount: '10.000000',
    fiat_amount: '270.00',
    as_of: '2026-12-05T12:00:00.000Z',
    expires_at: '2026-12-05T12:01:00.000Z',
    validated: true,
    degraded: false,
    reference_only: true,
    sources: [],
    ...overrides,
  };
}

function context(current: Quote) {
  const store = new MemoryProposalStore();
  return {
    store,
    context: {
      quotes: { get: (id: string) => (id === current.id ? current : null) },
      markets: new FixtureMarketClient(),
      safety: new SafetyGate([key], { id: () => 'audit' }),
      store,
      agentSecret: 'secret-1',
      id: () => 'proposal-1',
      now: () => new Date('2026-12-05T12:00:00.000Z'),
    },
  };
}

describe('prepare tools', () => {
  it('previews a payout without storing it or moving money', async () => {
    const { context: tools, store } = context(quote('pay_with_usdt'));
    const result = await preparePayWithUsdt(tools, {
      quoteId: 'quote-1',
      phone: '260763456789',
      countryIso3: 'ZMB',
      idempotencyKey: 'pay-1',
      dryRun: true,
    });

    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }
    const proposal = result.data as { dry_run: boolean; moves_money: boolean; approvable: boolean; quote: { sources: unknown } };
    assert.equal(proposal.dry_run, true);
    assert.equal(proposal.moves_money, false);
    assert.equal(proposal.approvable, true);
    assert.deepEqual(proposal.quote.sources, []);
    assert.equal(await store.find('proposal-1'), null);
  });

  it('stores a buy proposal and does not move money', async () => {
    const { context: tools, store } = context(quote('buy_usdt'));
    const result = await requestBuy(tools, {
      offerId: 'fixture-usdt-1',
      quoteId: 'quote-1',
      buyerAddress: '0x0000000000000000000000000000000000000001',
      idempotencyKey: 'buy-1',
      dryRun: false,
    });

    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }
    const proposal = result.data as { id: string; moves_money: boolean; status: string; quote: { id: string; as_of: string } };
    assert.equal(proposal.moves_money, false);
    assert.equal(proposal.status, 'awaiting_approval');
    assert.equal(proposal.quote.id, 'quote-1');
    assert.equal(proposal.quote.as_of, '2026-12-05T12:00:00.000Z');
    assert.equal((await store.find(proposal.id))?.id, proposal.id);
  });

  it('resolves a mainnet ENS name before storing the buyer address', async () => {
    const { context: tools } = context(quote('buy_usdt'));
    tools.resolveEnsName = async name => (name === 'alice.eth' ? '0x0000000000000000000000000000000000000002' : null);
    const result = await requestBuy(tools, {
      offerId: 'fixture-usdt-1',
      quoteId: 'quote-1',
      buyerAddress: 'alice.eth',
      idempotencyKey: 'buy-ens',
      dryRun: true,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal((result.data as { buyer_address?: string }).buyer_address, '0x0000000000000000000000000000000000000002');
    }
  });

  it('refuses to submit a degraded quote', async () => {
    const { context: tools } = context(quote('pay_with_usdt', { validated: false, degraded: true }));
    const result = await preparePayWithUsdt(tools, {
      quoteId: 'quote-1',
      phone: '260763456789',
      idempotencyKey: 'pay-2',
      dryRun: false,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /validated two-source/);
    }
  });
});
