import { absoluteBps, parseDecimal, signedBps } from '../decimal.ts';
import type { ReferenceRate } from '../rates/types.ts';
import type { OfferKind } from './types.ts';

export const DEFAULT_MAX_DISTANCE_BPS = 300;

export type Comparison = {
  kind: OfferKind;
  currency: string;
  unit_price: string;
  reference_rate: string;
  premium_bps: string;
  distance_bps: string;
  max_distance_bps: number;
  within_band: boolean;
  as_of: string;
  validated: boolean;
  degraded: boolean;
  interpretation: string;
  reference_only: true;
};

export function compareOffer(input: {
  kind: OfferKind;
  currency: string;
  unitPrice: string;
  reference: ReferenceRate;
  maxDistanceBps: number;
}): Comparison {
  const currency = input.currency.trim().toUpperCase();
  if (currency !== input.reference.currency) {
    throw new Error(
      `Offer currency ${currency} does not match reference currency ${input.reference.currency}.`,
    );
  }
  if (!Number.isInteger(input.maxDistanceBps) || input.maxDistanceBps < 0) {
    throw new Error('max_distance_bps must be a non-negative integer.');
  }

  const unit = parseDecimal(input.unitPrice);
  const reference = parseDecimal(input.reference.fiat_per_usdt);
  const premium = signedBps(unit, reference);
  const distance = absoluteBps(unit, reference);
  const withinBand = distance <= BigInt(input.maxDistanceBps);

  return {
    kind: input.kind,
    currency,
    unit_price: input.unitPrice,
    reference_rate: input.reference.fiat_per_usdt,
    premium_bps: premium.toString(),
    distance_bps: distance.toString(),
    max_distance_bps: input.maxDistanceBps,
    within_band: withinBand,
    as_of: input.reference.as_of,
    validated: input.reference.validated,
    degraded: input.reference.degraded,
    interpretation: interpret(input.kind, premium, withinBand, input.maxDistanceBps),
    reference_only: true,
  };
}

function interpret(
  kind: OfferKind,
  premium: bigint,
  withinBand: boolean,
  maxDistanceBps: number,
): string {
  const band = withinBand
    ? `Inside the ${maxDistanceBps} bps band.`
    : `Outside the ${maxDistanceBps} bps band.`;

  if (premium === 0n) {
    return `The offer matches the reference rate. ${band}`;
  }

  const direction = premium > 0n ? 'above' : 'below';
  if (kind === 'sell_usdt') {
    return premium > 0n
      ? `This USDT listing is priced ${direction} the reference, so the buyer pays more local currency per USDT. ${band}`
      : `This USDT listing is priced ${direction} the reference, so the buyer pays less local currency per USDT. ${band}`;
  }

  return premium > 0n
    ? `This MoMo offer is priced ${direction} the reference, so the USDT filler receives more local currency per USDT. ${band}`
    : `This MoMo offer is priced ${direction} the reference, so the USDT filler receives less local currency per USDT. ${band}`;
}
