import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateRecipient } from './recipient.ts';

describe('validateRecipient', () => {
  it('recognises the Zambian sandbox MSISDNs', () => {
    assert.equal(validateRecipient('260763456789', 'ZMB').network_slug, 'mtn-momo-zmb');
    assert.equal(validateRecipient('0973456789').network_slug, 'airtel-money-zmb');
    assert.equal(validateRecipient('+260953456700').network_label, 'Zamtel Kwacha');
    assert.equal(validateRecipient('260763456789', 'ZMB').ready_for_payout, true);
  });

  it('rejects a country mismatch and an unknown prefix', () => {
    const mismatch = validateRecipient('260763456789', 'KEN');
    assert.equal(mismatch.valid, false);
    assert.match(mismatch.reason ?? '', /not KEN/);

    const unknown = validateRecipient('260123456789', 'ZMB');
    assert.equal(unknown.ready_for_payout, false);
  });

  it('parses a known market without treating it as ready for payout', () => {
    const kenya = validateRecipient('254712345678', 'KEN');
    assert.equal(kenya.valid, true);
    assert.equal(kenya.ready_for_payout, false);
    assert.equal(kenya.network_slug, null);
  });
});
