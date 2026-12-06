import { formatDecimal, parseDecimal } from '../decimal.ts';
import { compareOffer, DEFAULT_MAX_DISTANCE_BPS } from '../markets/compare.ts';
import type { MarketClient } from '../markets/types.ts';
import type { Quote } from '../rates/quotes.ts';
import type { ReferenceRate } from '../rates/types.ts';
import { validateRecipient } from '../recipient.ts';
import { fingerprint, SafetyError, type SafetyGate } from '../safety/gate.ts';
import { APPROVAL_TEXT, type AgentProposal, type ProposalStore } from '../safety/store.ts';
import type { ToolResult } from './readTools.ts';

export type PrepareContext = {
  quotes: { get(id: string): Quote | null };
  markets: MarketClient;
  safety: SafetyGate;
  store: ProposalStore;
  /** Secret configured for this process. Never accepted as a tool argument. */
  agentSecret: string | undefined;
  /** Resolves a mainnet ENS name. Absent when this process cannot reach mainnet. */
  resolveEnsName?: (name: string) => Promise<string | null>;
  now?: () => Date;
  id?: () => string;
};

const BUYER_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export async function preparePayWithUsdt(
  context: PrepareContext,
  input: {
    quoteId: string;
    phone: string;
    countryIso3?: string;
    idempotencyKey: string;
    dryRun: boolean;
  },
): Promise<ToolResult> {
  try {
    const quote = requireQuote(context, input.quoteId, 'pay_with_usdt');
    const recipient = validateRecipient(input.phone, input.countryIso3);
    const blocked = [
      recipient.ready_for_payout ? null : recipient.reason || 'Recipient is not ready for a payout.',
      quoteBlock(quote),
    ].filter((reason): reason is string => Boolean(reason));
    const body = {
      kind: 'pay_with_usdt' as const,
      quote_id: quote.id,
      phone: recipient.e164,
      country_iso3: recipient.country_iso3,
      network_slug: recipient.network_slug,
      usdt_amount: quote.usdt_amount,
      fiat_amount: quote.fiat_amount,
      currency: quote.currency,
    };
    return await finish(context, {
      tool: 'prepare_pay_with_usdt',
      scope: 'prepare_pay',
      idempotencyKey: input.idempotencyKey,
      fingerprint: fingerprint(body),
      usdtAmount: quote.usdt_amount,
      recipient: recipient.e164,
      dryRun: input.dryRun,
      blocked,
      build: (agentKeyId, proposalId, createdAt) => ({
        ...baseProposal(context, proposalId, agentKeyId, input.idempotencyKey, input.dryRun, quote, createdAt),
        kind: 'pay_with_usdt',
        approvable: blocked.length === 0,
        blocked_reason: blocked[0] ?? null,
        recipient: {
          e164: recipient.e164 ?? '',
          country_iso3: recipient.country_iso3,
          network_slug: recipient.network_slug,
          network_label: recipient.network_label,
        },
        offer_id: null,
        buyer_address: null,
        comparison: null,
      }),
    });
  } catch (error) {
    return failure(error);
  }
}

export async function requestBuy(
  context: PrepareContext,
  input: {
    offerId: string;
    quoteId: string;
    buyerAddress: string;
    idempotencyKey: string;
    dryRun: boolean;
  },
): Promise<ToolResult> {
  try {
    const buyerAddress = await canonicalBuyerAddress(context, input.buyerAddress);
    const quote = requireQuote(context, input.quoteId, 'buy_usdt');
    const offers = await context.markets.listOffers();
    const offer = offers.find(row => row.kind === 'sell_usdt' && row.id === input.offerId);
    if (!offer || offer.status !== 'open') {
      throw new Error(`Open Sell USDT offer ${input.offerId} was not found.`);
    }
    if (offer.currency.toUpperCase() !== quote.currency) {
      throw new Error(`Offer currency ${offer.currency} does not match quote currency ${quote.currency}.`);
    }
    if (formatDecimal(parseDecimal(offer.usdt_amount), 6) !== formatDecimal(parseDecimal(quote.usdt_amount), 6)) {
      throw new Error(
        `Quote is for ${quote.usdt_amount} USDT. Quote the offer amount ${offer.usdt_amount} USDT before requesting it.`,
      );
    }

    const comparison = compareOffer({
      kind: 'sell_usdt',
      currency: offer.currency,
      unitPrice: offer.unit_price,
      reference: referenceFromQuote(quote),
      maxDistanceBps: DEFAULT_MAX_DISTANCE_BPS,
    });
    const blocked = [
      comparison.within_band ? null : comparison.interpretation,
      quoteBlock(quote),
    ].filter((reason): reason is string => Boolean(reason));
    const body = {
      kind: 'buy_usdt' as const,
      offer_id: offer.id,
      quote_id: quote.id,
      buyer_address: buyerAddress,
      usdt_amount: offer.usdt_amount,
      unit_price: offer.unit_price,
      currency: offer.currency,
    };

    return await finish(context, {
      tool: 'request_buy',
      scope: 'prepare_buy',
      idempotencyKey: input.idempotencyKey,
      fingerprint: fingerprint(body),
      usdtAmount: offer.usdt_amount,
      recipient: null,
      dryRun: input.dryRun,
      blocked,
      build: (agentKeyId, proposalId, createdAt) => ({
        ...baseProposal(context, proposalId, agentKeyId, input.idempotencyKey, input.dryRun, quote, createdAt),
        kind: 'buy_usdt',
        usdt_amount: formatDecimal(parseDecimal(offer.usdt_amount), 6),
        fiat_amount: formatDecimal(parseDecimal(offer.fiat_amount), 2),
        currency: offer.currency.toUpperCase(),
        approvable: blocked.length === 0,
        blocked_reason: blocked[0] ?? null,
        recipient: null,
        offer_id: offer.id,
        buyer_address: buyerAddress,
        comparison,
      }),
    });
  } catch (error) {
    return failure(error);
  }
}

async function canonicalBuyerAddress(context: PrepareContext, raw: string): Promise<string> {
  const value = raw.trim();
  if (BUYER_ADDRESS.test(value)) {
    return value.toLowerCase();
  }
  const resolved = await context.resolveEnsName?.(value);
  if (!resolved || !BUYER_ADDRESS.test(resolved)) {
    throw new Error('buyer_address must be a 0x wallet address or a mainnet ENS name that resolves.');
  }
  return resolved.toLowerCase();
}

export async function getTradeStatus(
  context: PrepareContext & {
    remoteStatus?: (subject: 'pay' | 'listing', id: string) => Promise<unknown>;
  },
  input: { subject: 'proposal' | 'pay' | 'listing'; id: string },
): Promise<ToolResult> {
  try {
    context.safety.authorize({
      secret: context.agentSecret,
      scope: 'status',
      tool: 'get_trade_status',
    });
  } catch (error) {
    return failure(error);
  }

  try {
    if (input.subject === 'proposal') {
      const proposal = await context.store.find(input.id);
      if (!proposal) {
        return { ok: false, code: 'invalid', error: `Proposal ${input.id} was not found in this process.` };
      }
      return { ok: true, data: { subject: 'proposal', proposal, moves_money: false } };
    }
    if (!context.remoteStatus) {
      return {
        ok: false,
        code: 'invalid',
        error: 'Trade status needs EMPIYA_API_BASE_URL and EMPIYA_AGENT_SERVICE_TOKEN.',
      };
    }
    return { ok: true, data: await context.remoteStatus(input.subject, input.id) };
  } catch (error) {
    return failure(error);
  }
}

function requireQuote(context: PrepareContext, quoteId: string, direction: Quote['direction']): Quote {
  const quote = context.quotes.get(quoteId);
  if (!quote) {
    throw new Error('Quote was not found or has expired. Request a new quote.');
  }
  if (quote.direction !== direction) {
    throw new Error(`Quote ${quoteId} is for ${quote.direction}, not ${direction}.`);
  }
  return quote;
}

function quoteBlock(quote: Quote): string | null {
  if (!quote.validated || quote.degraded) {
    return 'Quote is not a validated two-source rate. Refusing to prepare a payment on it.';
  }
  return null;
}

function referenceFromQuote(quote: Quote): ReferenceRate {
  return {
    currency: quote.currency,
    fiat_per_usdt: quote.rate,
    usdt_usd: '0.00000000',
    usd_fiat: '0.00000000',
    as_of: quote.as_of,
    validated: quote.validated,
    degraded: quote.degraded,
    reference_only: true,
    sources: quote.sources,
  };
}

function baseProposal(
  context: PrepareContext,
  id: string,
  agentKeyId: string,
  idempotencyKey: string,
  dryRun: boolean,
  quote: Quote,
  createdAt: string,
): Omit<
  AgentProposal,
  | 'kind'
  | 'approvable'
  | 'blocked_reason'
  | 'recipient'
  | 'offer_id'
  | 'buyer_address'
  | 'comparison'
  | 'usdt_amount'
  | 'fiat_amount'
  | 'currency'
> & Pick<AgentProposal, 'usdt_amount' | 'fiat_amount' | 'currency'> {
  return {
    id,
    status: 'awaiting_approval',
    dry_run: dryRun,
    moves_money: false,
    agent_key_id: agentKeyId,
    idempotency_key: idempotencyKey,
    fingerprint: '',
    usdt_amount: quote.usdt_amount,
    fiat_amount: quote.fiat_amount,
    currency: quote.currency,
    quote: {
      id: quote.id,
      rate: quote.rate,
      as_of: quote.as_of,
      expires_at: quote.expires_at,
      validated: quote.validated,
      degraded: quote.degraded,
      sources: quote.sources,
    },
    approval: APPROVAL_TEXT,
    created_at: createdAt,
  };
}

async function finish(
  context: PrepareContext,
  input: {
    tool: string;
    scope: 'prepare_pay' | 'prepare_buy';
    idempotencyKey: string;
    fingerprint: string;
    usdtAmount: string;
    recipient: string | null;
    dryRun: boolean;
    blocked: string[];
    build: (agentKeyId: string, proposalId: string, createdAt: string) => AgentProposal;
  },
): Promise<ToolResult> {
  if (!input.dryRun && input.blocked.length > 0) {
    return { ok: false, code: 'invalid', error: input.blocked[0] };
  }

  const reservation = context.safety.reserve({
    secret: context.agentSecret,
    scope: input.scope,
    tool: input.tool,
    idempotencyKey: input.idempotencyKey,
    fingerprint: input.fingerprint,
    usdtAmount: input.usdtAmount,
    recipient: input.recipient,
    dryRun: input.dryRun,
  });

  if (reservation.replay && reservation.proposalId) {
    const existing = await context.store.find(reservation.proposalId);
    if (existing) {
      return { ok: true, data: existing };
    }
  }

  const proposal = input.build(
    reservation.agentKeyId,
    (context.id ?? (() => crypto.randomUUID()))(),
    (context.now ?? (() => new Date()))().toISOString(),
  );
  proposal.fingerprint = input.fingerprint;
  proposal.dry_run = input.dryRun;

  if (input.dryRun) {
    return { ok: true, data: proposal };
  }

  try {
    const stored = await context.store.save(proposal);
    if (stored.replay) {
      reservation.release();
      context.safety.remember(reservation.agentKeyId, input.idempotencyKey, input.fingerprint, stored.proposal.id);
      return { ok: true, data: stored.proposal };
    }
    context.safety.attach(input.idempotencyKey, reservation.agentKeyId, stored.proposal.id);
    return { ok: true, data: stored.proposal };
  } catch (error) {
    reservation.release();
    throw error;
  }
}

function failure(error: unknown): ToolResult {
  if (error instanceof SafetyError) {
    return { ok: false, code: error.code, error: error.message };
  }
  return {
    ok: false,
    code: 'invalid',
    error: error instanceof Error ? error.message : 'Tool failed.',
  };
}
