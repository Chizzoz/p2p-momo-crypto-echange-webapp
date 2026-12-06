import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { keyFromWhoami } from './remoteKey.ts';

describe('profile agent keys', () => {
  it('turns a whoami response into one local key', () => {
    const key = keyFromWhoami('empiya_abc', {
      id: 'user-4',
      scopes: ['read', 'quote', 'prepare_pay', 'prepare_buy', 'status'],
      max_usdt_per_action: '25',
      max_usdt_per_day: '50',
      allowlist: ['260763456789'],
    });

    assert.equal(key.id, 'user-4');
    assert.equal(key.secret, 'empiya_abc');
    assert.equal(key.maxUsdtPerAction, '25');
    assert.deepEqual(key.allowlist, ['+260763456789']);
  });
});
