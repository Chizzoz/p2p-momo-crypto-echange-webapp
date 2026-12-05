import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SafetyError, SafetyGate, loadAgentKeys, type AgentKey } from './gate.ts';

const key: AgentKey = {
  id: 'demo',
  secret: 'secret-1',
  scopes: ['prepare_pay', 'prepare_buy', 'status'],
  maxUsdtPerAction: '50',
  maxUsdtPerDay: '50',
  allowlist: ['+260763456789'],
};

function gate(now = () => new Date('2026-12-05T12:00:00.000Z')): SafetyGate {
  return new SafetyGate([key], { now, id: () => 'audit-1' });
}

function reserve(safety: SafetyGate, overrides: Partial<Parameters<SafetyGate['reserve']>[0]> = {}) {
  return safety.reserve({
    secret: 'secret-1',
    scope: 'prepare_pay',
    tool: 'prepare_pay_with_usdt',
    idempotencyKey: 'pay-1',
    fingerprint: 'abc',
    usdtAmount: '20',
    recipient: '+260763456789',
    dryRun: false,
    ...overrides,
  });
}

describe('SafetyGate', () => {
  it('rejects a missing key, a wrong scope, and a recipient outside the allowlist', () => {
    const safety = gate();
    assert.throws(() => reserve(safety, { secret: undefined }), (error: unknown) => {
      return error instanceof SafetyError && error.code === 'unauthorized';
    });
    assert.throws(() => reserve(safety, { scope: 'quote', idempotencyKey: 'quote-1' }), (error: unknown) => {
      return error instanceof SafetyError && error.code === 'forbidden';
    });
    assert.throws(() => reserve(safety, { recipient: '+254712345678', idempotencyKey: 'pay-2' }), (error: unknown) => {
      return error instanceof SafetyError && error.code === 'allowlist';
    });
    assert.equal(safety.auditEntries().every(entry => entry.outcome === 'denied'), true);
  });

  it('enforces the per-action limit and the daily limit', () => {
    const safety = gate();
    assert.throws(() => reserve(safety, { usdtAmount: '50.01', idempotencyKey: 'too-big' }), (error: unknown) => {
      return error instanceof SafetyError && error.code === 'limit';
    });
    reserve(safety, { idempotencyKey: 'a', usdtAmount: '30' });
    assert.throws(() => reserve(safety, { idempotencyKey: 'b', usdtAmount: '30' }), (error: unknown) => {
      return error instanceof SafetyError && error.code === 'limit';
    });
  });

  it('does not spend the daily limit twice for the same idempotency key', () => {
    const safety = gate();
    const first = reserve(safety, { usdtAmount: '20' });
    safety.attach('pay-1', first.agentKeyId, 'proposal-1');
    const replay = reserve(safety);
    assert.equal(replay.replay, true);
    assert.equal(replay.proposalId, 'proposal-1');
    const second = reserve(safety, { idempotencyKey: 'pay-2', usdtAmount: '20' });
    assert.equal(second.replay, false);
    assert.equal(second.spentToday, '40.000000');
  });

  it('rejects the same idempotency key used for a different proposal', () => {
    const safety = gate();
    const first = reserve(safety);
    safety.attach('pay-1', first.agentKeyId, 'proposal-1');
    assert.throws(() => reserve(safety, { fingerprint: 'different' }), (error: unknown) => {
      return error instanceof SafetyError && error.code === 'idempotency';
    });
  });

  it('keeps a dry run off the daily total', () => {
    const safety = gate();
    const preview = reserve(safety, { dryRun: true, usdtAmount: '40' });
    assert.equal(preview.dryRun, true);
    assert.equal(preview.spentToday, '0.000000');
    const submitted = reserve(safety, { idempotencyKey: 'pay-2', usdtAmount: '40' });
    assert.equal(submitted.spentToday, '40.000000');
  });

  it('resets the daily total on the next UTC day', () => {
    let now = new Date('2026-12-05T23:00:00.000Z');
    const safety = gate(() => now);
    reserve(safety, { usdtAmount: '40' });
    now = new Date('2026-12-06T00:10:00.000Z');
    const next = reserve(safety, { idempotencyKey: 'tomorrow', usdtAmount: '40' });
    assert.equal(next.spentToday, '40.000000');
  });

  it('reads spending limits from either camelCase or snake_case fields', () => {
    const snake = loadAgentKeys(JSON.stringify([{
      id: 'judge',
      secret: 'local-demo-secret',
      scopes: ['prepare_pay', 'status'],
      max_usdt_per_action: '25',
      max_usdt_per_day: '50',
      allowlist: ['260763456789'],
    }]));
    assert.equal(snake[0]?.maxUsdtPerAction, '25');
    assert.equal(snake[0]?.maxUsdtPerDay, '50');
    assert.deepEqual(snake[0]?.allowlist, ['+260763456789']);

    const safety = new SafetyGate(snake);
    assert.throws(
      () => safety.reserve({
        secret: 'local-demo-secret',
        scope: 'prepare_pay',
        tool: 'prepare_pay_with_usdt',
        idempotencyKey: 'over',
        fingerprint: 'fp',
        usdtAmount: '25.01',
        recipient: '+260763456789',
        dryRun: false,
      }),
      (error: unknown) => error instanceof SafetyError && error.code === 'limit',
    );
  });

  it('returns a released reservation to the daily budget', () => {
    const safety = gate();
    const reservation = reserve(safety, { usdtAmount: '40' });
    reservation.release();
    const again = reserve(safety, { idempotencyKey: 'pay-2', usdtAmount: '40' });
    assert.equal(again.spentToday, '40.000000');
  });
});
