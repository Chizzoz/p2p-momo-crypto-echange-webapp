import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SafetyGate, type AgentKey } from '../safety/gate.ts';
import { diagnoseSettlements } from './watch.ts';

const key: AgentKey = {
  id: 'demo',
  secret: 'secret-1',
  scopes: ['status'],
  maxUsdtPerAction: '50',
  maxUsdtPerDay: '50',
  allowlist: [],
};

describe('diagnoseSettlements', () => {
  it('does not call the operator when the app is not configured', async () => {
    const result = await diagnoseSettlements({
      safety: new SafetyGate([key]),
      agentSecret: 'secret-1',
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /does not call the operator/);
    }
  });
});
