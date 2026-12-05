import { compareOffer, DEFAULT_MAX_DISTANCE_BPS } from '../markets/compare.ts';
import type { MarketClient, OfferKind } from '../markets/types.ts';
import { validateRecipient } from '../recipient.ts';
import { RateError } from '../rates/types.ts';
import type { QuoteService } from '../rates/quotes.ts';
import type { RateEngine } from '../rates/engine.ts';
import type { QuoteDirection } from '../rates/quotes.ts';

export type ToolSuccess = { ok: true; data: unknown };
export type ToolFailure = { ok: false; code: string; error: string; details?: unknown };
export type ToolResult = ToolSuccess | ToolFailure;

export type ReadToolContext = {
  rates: RateEngine;
  quotes: QuoteService;
  markets: MarketClient;
};

export async function getReferenceRate(
  context: ReadToolContext,
  currency: string,
): Promise<ToolResult> {
  try {
    return { ok: true, data: await context.rates.reference(currency) };
  } catch (error) {
    return failure(error);
  }
}

export async function getQuote(
  context: ReadToolContext,
  input: {
    direction: QuoteDirection;
    currency: string;
    usdtAmount?: string;
    fiatAmount?: string;
  },
): Promise<ToolResult> {
  try {
    const quote = await context.quotes.create(input);
    return {
      ok: true,
      data: {
        ...quote,
        moves_money: false,
        note: 'This quote is reference pricing with an expiry. It does not reserve liquidity or move funds.',
      },
    };
  } catch (error) {
    return failure(error);
  }
}

export async function listOffers(
  context: ReadToolContext,
  filter: { currency?: string; kind?: OfferKind } = {},
): Promise<ToolResult> {
  try {
    const currency = filter.currency?.trim().toUpperCase();
    const offers = await context.markets.listOffers();
    const filtered = offers.filter(offer => {
      if (currency && offer.currency.toUpperCase() !== currency) {
        return false;
      }
      if (filter.kind && offer.kind !== filter.kind) {
        return false;
      }
      return true;
    });
    return { ok: true, data: { offers: filtered, count: filtered.length } };
  } catch (error) {
    return failure(error);
  }
}

export async function compareOfferToMarket(
  context: ReadToolContext,
  input: {
    kind: OfferKind;
    currency: string;
    unitPrice: string;
    maxDistanceBps?: number;
  },
): Promise<ToolResult> {
  try {
    const reference = await context.rates.reference(input.currency);
    return {
      ok: true,
      data: compareOffer({
        kind: input.kind,
        currency: input.currency,
        unitPrice: input.unitPrice,
        reference,
        maxDistanceBps: input.maxDistanceBps ?? DEFAULT_MAX_DISTANCE_BPS,
      }),
    };
  } catch (error) {
    return failure(error);
  }
}

export function validateRecipientTool(phone: string, countryIso3?: string): ToolResult {
  return { ok: true, data: validateRecipient(phone, countryIso3) };
}

function failure(error: unknown): ToolFailure {
  if (error instanceof RateError) {
    return {
      ok: false,
      code: error.code,
      error: error.message,
      details: error.reports,
    };
  }

  return {
    ok: false,
    code: 'invalid',
    error: error instanceof Error ? error.message : 'Tool failed.',
  };
}
