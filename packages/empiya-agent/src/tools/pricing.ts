import { formatDecimal, multiplyRound, parseDecimal, roundDecimal } from '../decimal.ts';
import type { ReferenceRate } from '../rates/types.ts';
import { RateError } from '../rates/types.ts';
import { SafetyError, type SafetyGate } from '../safety/gate.ts';
import type { ToolResult } from './readTools.ts';

/** A lister may price up to 5% under or 10% over the reference. */
export const MIN_SPREAD_BPS = -500;
export const MAX_SPREAD_BPS = 1000;

export type ListPrice = {
  kind: 'sell_usdt_list_price';
  moves_money: false;
  creates_listing: false;
  reference_only: true;
  currency: string;
  usdt_amount: string;
  spread_bps: number;
  reference_rate: string;
  unit_price: string;
  fiat_amount: string;
  as_of: string;
  validated: true;
  degraded: false;
  sources: ReferenceRate['sources'];
  note: string;
};

export function suggestListPrice(input: {
  reference: ReferenceRate;
  usdtAmount: string;
  spreadBps: number;
}): ListPrice {
  if (!Number.isInteger(input.spreadBps) || input.spreadBps < MIN_SPREAD_BPS || input.spreadBps > MAX_SPREAD_BPS) {
    throw new Error(`spread_bps must be an integer from ${MIN_SPREAD_BPS} to ${MAX_SPREAD_BPS}.`);
  }
  if (!input.reference.validated || input.reference.degraded) {
    throw new Error('Reference rate is not a validated two-source rate. Refusing to suggest a list price.');
  }

  const usdt = roundDecimal(parseDecimal(input.usdtAmount), 6);
  if (usdt <= 0n) {
    throw new Error('USDT amount must be greater than zero.');
  }

  const reference = parseDecimal(input.reference.fiat_per_usdt);
  const multiplier = 10000n + BigInt(input.spreadBps);
  const unit = roundDecimal((reference * multiplier + 5000n) / 10000n, 6);
  if (unit <= 0n) {
    throw new Error('The suggested unit price is zero. Choose a smaller discount.');
  }
  const fiat = roundDecimal(multiplyRound(usdt, unit), 2);
  if (fiat <= 0n) {
    throw new Error('The suggested fiat amount is zero.');
  }

  return {
    kind: 'sell_usdt_list_price',
    moves_money: false,
    creates_listing: false,
    reference_only: true,
    currency: input.reference.currency,
    usdt_amount: formatDecimal(usdt, 6),
    spread_bps: input.spreadBps,
    reference_rate: input.reference.fiat_per_usdt,
    unit_price: formatDecimal(unit, 6),
    fiat_amount: formatDecimal(fiat, 2),
    as_of: input.reference.as_of,
    validated: true,
    degraded: false,
    sources: input.reference.sources,
    note: 'Suggested list price only. It does not create a listing or move money. A person lists from the e-Mpiya app.',
  };
}

export async function suggestListPriceTool(
  context: {
    rates: { reference(currency: string): Promise<ReferenceRate> };
    safety: SafetyGate;
    agentSecret: string | undefined;
  },
  input: { currency: string; usdtAmount: string; spreadBps: number },
): Promise<ToolResult> {
  try {
    context.safety.authorize({
      secret: context.agentSecret,
      scope: 'quote',
      tool: 'suggest_list_price',
    });
    const reference = await context.rates.reference(input.currency);
    return { ok: true, data: suggestListPrice({ reference, usdtAmount: input.usdtAmount, spreadBps: input.spreadBps }) };
  } catch (error) {
    if (error instanceof SafetyError) {
      return { ok: false, code: error.code, error: error.message };
    }
    if (error instanceof RateError) {
      return { ok: false, code: error.code, error: error.message, details: error.reports };
    }
    return { ok: false, code: 'invalid', error: error instanceof Error ? error.message : 'Tool failed.' };
  }
}
