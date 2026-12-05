import { createHash, timingSafeEqual } from 'node:crypto';
import { formatDecimal, parseDecimal } from '../decimal.ts';

export const SCOPES = ['read', 'quote', 'prepare_pay', 'prepare_buy', 'status'] as const;
export type Scope = (typeof SCOPES)[number];

export type AgentKey = {
  id: string;
  secret: string;
  scopes: Scope[];
  /** Maximum USDT for one proposal. */
  maxUsdtPerAction: string;
  /** Maximum USDT reserved for proposals on one UTC day. */
  maxUsdtPerDay: string;
  /** E.164 numbers allowed to receive a payout. Empty denies every payout. */
  allowlist: string[];
};

export type AuditEntry = {
  id: string;
  at: string;
  agent_key_id: string | null;
  tool: string;
  idempotency_key: string | null;
  outcome: 'ok' | 'denied';
  code: string;
  usdt_amount: string | null;
};

export class SafetyError extends Error {
  constructor(
    message: string,
    readonly code: 'unauthorized' | 'forbidden' | 'limit' | 'allowlist' | 'idempotency' | 'invalid',
  ) {
    super(message);
    this.name = 'SafetyError';
  }
}

export type Reservation = {
  agentKeyId: string;
  dryRun: boolean;
  replay: boolean;
  proposalId: string | null;
  usdtAmount: string;
  spentToday: string;
  remainingToday: string;
  release: () => void;
};

type SpendBucket = { day: string; total: bigint };
type IdempotencyRecord = { fingerprint: string; proposalId: string; usdtAmount: bigint };

/**
 * Enforces agent keys, spend limits, the recipient allowlist, and idempotency.
 * Reserving a spend does not move money. Releasing a reservation returns the daily budget.
 */
export class SafetyGate {
  private readonly spent = new Map<string, SpendBucket>();
  private readonly idempotency = new Map<string, IdempotencyRecord>();
  private readonly auditLog: AuditEntry[] = [];
  private readonly now: () => Date;
  private readonly id: () => string;

  constructor(
    private readonly keys: AgentKey[],
    options: { now?: () => Date; id?: () => string } = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.id = options.id ?? (() => crypto.randomUUID());
  }

  auditEntries(): AuditEntry[] {
    return this.auditLog.map(entry => ({ ...entry }));
  }

  /** Check the process key and scope. Does not reserve a spend. */
  authorize(input: { secret: string | undefined; scope: Scope; tool: string }): { agentKeyId: string } {
    const key = this.authenticate(input.secret, input.tool, null);
    if (!key.scopes.includes(input.scope)) {
      this.deny(key.id, input.tool, null, null, 'forbidden', `Key ${key.id} cannot call ${input.tool}.`);
    }
    this.allow(key.id, input.tool, null, null, 'authorized');
    return { agentKeyId: key.id };
  }

  /** Record a proposal the Laravel app already stored, without reserving the spend again. */
  remember(agentKeyId: string, idempotencyKey: string, fingerprintValue: string, proposalId: string): void {
    const recordKey = `${agentKeyId}:${idempotencyKey.trim()}`;
    const existing = this.idempotency.get(recordKey);
    if (existing && existing.fingerprint !== fingerprintValue) {
      throw new SafetyError('This idempotency key was already used for a different proposal.', 'idempotency');
    }
    this.idempotency.set(recordKey, {
      fingerprint: fingerprintValue,
      proposalId,
      usdtAmount: existing?.usdtAmount ?? 0n,
    });
  }

  reserve(input: {
    secret: string | undefined;
    scope: Scope;
    tool: string;
    idempotencyKey: string;
    fingerprint: string;
    usdtAmount: string;
    recipient: string | null;
    dryRun: boolean;
  }): Reservation {
    const idempotencyKey = input.idempotencyKey.trim();
    if (!idempotencyKey) {
      this.deny(null, input.tool, null, input.usdtAmount, 'invalid', 'idempotency_key is required.');
    }

    const key = this.authenticate(input.secret, input.tool, idempotencyKey);
    if (!key.scopes.includes(input.scope)) {
      this.deny(key.id, input.tool, idempotencyKey, input.usdtAmount, 'forbidden', `Key ${key.id} cannot call ${input.tool}.`);
    }

    if (input.recipient !== null) {
      const recipient = normalizeE164(input.recipient);
      const allowed = key.allowlist.map(normalizeE164);
      if (!allowed.includes(recipient)) {
        this.deny(
          key.id,
          input.tool,
          idempotencyKey,
          input.usdtAmount,
          'allowlist',
          'Recipient is not on this key’s allowlist.',
        );
      }
    }

    let amount: bigint;
    try {
      amount = parseDecimal(input.usdtAmount);
    } catch {
      this.deny(key.id, input.tool, idempotencyKey, input.usdtAmount, 'invalid', 'USDT amount is not a decimal.');
    }
    if (amount <= 0n) {
      this.deny(key.id, input.tool, idempotencyKey, input.usdtAmount, 'invalid', 'USDT amount must be greater than zero.');
    }

    const perAction = parseDecimal(key.maxUsdtPerAction);
    if (amount > perAction) {
      this.deny(
        key.id,
        input.tool,
        idempotencyKey,
        input.usdtAmount,
        'limit',
        `Amount exceeds the per-action limit of ${key.maxUsdtPerAction} USDT.`,
      );
    }

    const day = this.now().toISOString().slice(0, 10);
    const bucket = this.bucket(key.id, day);
    const recordKey = `${key.id}:${idempotencyKey}`;
    const existing = this.idempotency.get(recordKey);
    if (existing) {
      if (existing.fingerprint !== input.fingerprint) {
        this.deny(
          key.id,
          input.tool,
          idempotencyKey,
          input.usdtAmount,
          'idempotency',
          'This idempotency key was already used for a different proposal.',
        );
      }
      this.allow(key.id, input.tool, idempotencyKey, input.usdtAmount, 'replay');
      return {
        agentKeyId: key.id,
        dryRun: input.dryRun,
        replay: true,
        proposalId: existing.proposalId,
        usdtAmount: input.usdtAmount,
        spentToday: formatDecimal(bucket.total, 6),
        remainingToday: formatDecimal(remaining(parseDecimal(key.maxUsdtPerDay), bucket.total), 6),
        release: () => {},
      };
    }

    const nextTotal = bucket.total + amount;
    const dailyMax = parseDecimal(key.maxUsdtPerDay);
    if (nextTotal > dailyMax) {
      this.deny(
        key.id,
        input.tool,
        idempotencyKey,
        input.usdtAmount,
        'limit',
        `Amount exceeds the remaining daily limit of ${formatDecimal(remaining(dailyMax, bucket.total), 6)} USDT.`,
      );
    }

    if (!input.dryRun) {
      bucket.total = nextTotal;
      this.idempotency.set(recordKey, {
        fingerprint: input.fingerprint,
        proposalId: '',
        usdtAmount: amount,
      });
    }

    this.allow(key.id, input.tool, idempotencyKey, input.usdtAmount, input.dryRun ? 'dry_run' : 'reserved');
    const spent = input.dryRun ? bucket.total : nextTotal;
    return {
      agentKeyId: key.id,
      dryRun: input.dryRun,
      replay: false,
      proposalId: null,
      usdtAmount: formatDecimal(amount, 6),
      spentToday: formatDecimal(spent, 6),
      remainingToday: formatDecimal(remaining(dailyMax, spent), 6),
      release: () => {
        if (input.dryRun) {
          return;
        }
        const current = this.idempotency.get(recordKey);
        if (!current || current.proposalId) {
          return;
        }
        this.idempotency.delete(recordKey);
        const active = this.bucket(key.id, day);
        active.total = active.total > amount ? active.total - amount : 0n;
      },
    };
  }

  /** Keep a submitted reservation. A released reservation is one whose proposal was never stored. */
  attach(idempotencyKey: string, agentKeyId: string, proposalId: string): void {
    const record = this.idempotency.get(`${agentKeyId}:${idempotencyKey}`);
    if (!record) {
      throw new SafetyError('No open reservation for this idempotency key.', 'invalid');
    }
    record.proposalId = proposalId;
  }

  private authenticate(secret: string | undefined, tool: string, idempotencyKey: string | null): AgentKey {
    const presented = secret?.trim() ?? '';
    if (!presented) {
      this.deny(null, tool, idempotencyKey, null, 'unauthorized', 'EMPIYA_AGENT_API_KEY is not set for this process.');
    }
    const key = this.keys.find(candidate => secretsMatch(candidate.secret, presented));
    if (!key) {
      this.deny(null, tool, idempotencyKey, null, 'unauthorized', 'Agent API key was not recognized.');
    }
    return key;
  }

  private bucket(keyId: string, day: string): SpendBucket {
    const current = this.spent.get(keyId);
    if (!current || current.day !== day) {
      const fresh = { day, total: 0n };
      this.spent.set(keyId, fresh);
      return fresh;
    }
    return current;
  }

  private allow(
    agentKeyId: string,
    tool: string,
    idempotencyKey: string | null,
    usdtAmount: string | null,
    code: string,
  ): void {
    this.auditLog.push({
      id: this.id(),
      at: this.now().toISOString(),
      agent_key_id: agentKeyId,
      tool,
      idempotency_key: idempotencyKey,
      outcome: 'ok',
      code,
      usdt_amount: usdtAmount,
    });
  }

  private deny(
    agentKeyId: string | null,
    tool: string,
    idempotencyKey: string | null,
    usdtAmount: string | null,
    code: SafetyError['code'],
    message: string,
  ): never {
    this.auditLog.push({
      id: this.id(),
      at: this.now().toISOString(),
      agent_key_id: agentKeyId,
      tool,
      idempotency_key: idempotencyKey,
      outcome: 'denied',
      code,
      usdt_amount: usdtAmount,
    });
    throw new SafetyError(message, code);
  }
}

export function fingerprint(value: unknown): string {
  return createHash('sha256').update(canonical(value)).digest('hex');
}

export function normalizeE164(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 10) {
    throw new SafetyError('Recipient is not a full phone number.', 'invalid');
  }
  return `+${digits}`;
}

export function loadAgentKeys(raw: string | undefined): AgentKey[] {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('EMPIYA_AGENT_KEYS_JSON is not valid JSON.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('EMPIYA_AGENT_KEYS_JSON must be an array.');
  }
  return parsed.map(entry => {
    const key = entry as Record<string, unknown>;
    const id = typeof key.id === 'string' ? key.id : '';
    const secret = typeof key.secret === 'string' ? key.secret : '';
    if (!id || !secret || !Array.isArray(key.scopes)) {
      throw new Error('Each agent key needs id, secret, and scopes.');
    }
    const scopes = key.scopes.filter((scope): scope is Scope => SCOPES.includes(scope as Scope));
    if (scopes.length !== key.scopes.length) {
      throw new Error(`Key ${id} has an unknown scope.`);
    }
    const maxUsdtPerAction = String(key.maxUsdtPerAction ?? key.max_usdt_per_action ?? '');
    const maxUsdtPerDay = String(key.maxUsdtPerDay ?? key.max_usdt_per_day ?? '');
    parseDecimal(maxUsdtPerAction);
    parseDecimal(maxUsdtPerDay);
    const allowlist = Array.isArray(key.allowlist) ? key.allowlist : [];
    return {
      id,
      secret,
      scopes,
      maxUsdtPerAction,
      maxUsdtPerDay,
      allowlist: allowlist.map(phone => normalizeE164(String(phone))),
    };
  });
}

function secretsMatch(expected: string, presented: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(presented);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

function remaining(max: bigint, spent: bigint): bigint {
  return max > spent ? max - spent : 0n;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(item => canonical(item)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
