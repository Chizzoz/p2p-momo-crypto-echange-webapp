import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SafetyGate, type AgentKey } from '../safety/gate.ts';
import type { ReferenceRate } from '../rates/types.ts';
import { suggestListPrice, suggestListPriceTool } from './pricing.ts';

const reference: ReferenceRate = {
  currency: 'ZMW',
  fiat_per_usdt: '27.00000000',
  usdt_usd: '1.00000000',
  usd_fiat: '27.00000000',
  as_of: '2026-12-05T12:00:00.000Z',
  validated: true,
  degraded: false,
  reference_only: true,
  sources: [],
};

const key: AgentKey = {
  id: 'demo',
  secret: 'secret-1',
  scopes: ['quote'],
  maxUsdtPerAction: '50',
  maxUsdtPerDay: '50',
  allowlist: [],
};

describe('suggestListPrice', () => {
  it('prices a listing at the reference when the spread is zero', () => {
    const price = suggestListPrice({ reference, usdtAmount: '10', spreadBps: 0 });
    assert.equal(price.unit_price, '27.000000');
    assert.equal(price.fiat_amount, '270.00');
    assert.equal(price.moves_money, false);
    assert.equal(price.creates_listing, false);
    assert.equal(price.reference_only, true);
  });

  it('adds the requested spread in basis points', () => {
    const price = suggestListPrice({ reference, usdtAmount: '10', spreadBps: 100 });
    assert.equal(price.unit_price, '27.270000');
    assert.equal(price.fiat_amount, '272.70');
  });

  it('refuses a spread outside the allowed band', () => {
    assert.throws(
      () => suggestListPrice({ reference, usdtAmount: '10', spreadBps: 1001 }),
      /spread_bps/,
    );
  });

  it('refuses a degraded reference rate', () => {
    assert.throws(
      () => suggestListPrice({
        reference: { ...reference, validated: false, degraded: true },
        usdtAmount: '10',
        spreadBps: 0,
      }),
      /validated two-source/,
    );
  });

  it('does not spend the daily limit', async () => {
    const safety = new SafetyGate([key]);
    const result = await suggestListPriceTool(
      {
        rates: { reference: async () => reference },
        safety,
        agentSecret: 'secret-1',
      },
      { currency: 'ZMW', usdtAmount: '10', spreadBps: 0 },
    );
    assert.equal(result.ok, true);
    assert.equal(safety.auditEntries().at(-1)?.code, 'authorized');
  });
});
