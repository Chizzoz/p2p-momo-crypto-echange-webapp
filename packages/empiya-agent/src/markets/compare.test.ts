import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ReferenceRate } from '../rates/types.ts';
import { compareOffer } from './compare.ts';

const reference: ReferenceRate = {
  currency: 'ZMW',
  fiat_per_usdt: '27.00000000',
  usdt_usd: '1.00000000',
  usd_fiat: '27.00000000',
  as_of: '2026-12-04T12:00:00.000Z',
  validated: true,
  degraded: false,
  reference_only: true,
  sources: [],
};

describe('compareOffer', () => {
  it('keeps a listing inside the band when the premium is small', () => {
    const result = compareOffer({
      kind: 'sell_usdt',
      currency: 'zmw',
      unitPrice: '27.500000',
      reference,
      maxDistanceBps: 300,
    });

    assert.equal(result.within_band, true);
    assert.equal(result.premium_bps, '185');
    assert.match(result.interpretation, /buyer pays more/);
  });

  it('flags a MoMo offer outside the band', () => {
    const result = compareOffer({
      kind: 'sell_momo',
      currency: 'ZMW',
      unitPrice: '30',
      reference,
      maxDistanceBps: 300,
    });

    assert.equal(result.within_band, false);
    assert.match(result.interpretation, /filler receives more/);
  });
});
