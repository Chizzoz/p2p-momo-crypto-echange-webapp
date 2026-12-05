const SCALE = 8;
const SCALE_BI = 10n ** BigInt(SCALE);

export class DecimalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DecimalError';
  }
}

/** Parse a non-negative decimal string into a fixed 8-place integer. */
export function parseDecimal(input: string): bigint {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(input.trim());
  if (!match) {
    throw new DecimalError(`Invalid decimal: ${input}`);
  }

  const fraction = match[2] ?? '';
  if (fraction.length > SCALE) {
    throw new DecimalError(`More than ${SCALE} decimal places: ${input}`);
  }

  const whole = BigInt(match[1]);
  const frac = BigInt(fraction.padEnd(SCALE, '0'));
  return whole * SCALE_BI + frac;
}

export function formatDecimal(value: bigint, places: number): string {
  if (places < 0 || places > SCALE) {
    throw new DecimalError(`Decimal places must be 0..${SCALE}`);
  }

  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const rounded = roundDecimal(absolute, places);
  const whole = rounded / SCALE_BI;
  const fraction = (rounded % SCALE_BI).toString().padStart(SCALE, '0');
  const shown = places === 0 ? '' : `.${fraction.slice(0, places)}`;
  return `${negative ? '-' : ''}${whole.toString()}${shown}`;
}

/** Half away from zero, then keep the remaining places as zeros at scale 8. */
export function roundDecimal(value: bigint, places: number): bigint {
  if (places < 0 || places > SCALE) {
    throw new DecimalError(`Decimal places must be 0..${SCALE}`);
  }
  if (places === SCALE) {
    return value;
  }

  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const factor = 10n ** BigInt(SCALE - places);
  const kept = absolute / factor;
  const remainder = absolute % factor;
  const rounded = remainder * 2n >= factor ? kept + 1n : kept;
  const restored = rounded * factor;
  return negative ? -restored : restored;
}

export function multiplyRound(left: bigint, right: bigint): bigint {
  const product = left * right;
  const negative = product < 0n;
  const absolute = negative ? -product : product;
  const rounded = (absolute + SCALE_BI / 2n) / SCALE_BI;
  return negative ? -rounded : rounded;
}

export function divideRound(left: bigint, right: bigint): bigint {
  if (right === 0n) {
    throw new DecimalError('Division by zero');
  }

  const negative = (left < 0n) !== (right < 0n);
  const absoluteLeft = left < 0n ? -left : left;
  const absoluteRight = right < 0n ? -right : right;
  const rounded = (absoluteLeft * SCALE_BI + absoluteRight / 2n) / absoluteRight;
  return negative ? -rounded : rounded;
}

/** Signed distance of value from reference, in basis points. Truncates toward zero. */
export function signedBps(value: bigint, reference: bigint): bigint {
  if (reference === 0n) {
    throw new DecimalError('Reference rate is zero');
  }

  return ((value - reference) * 10000n) / reference;
}

export function absoluteBps(value: bigint, reference: bigint): bigint {
  const signed = signedBps(value, reference);
  return signed < 0n ? -signed : signed;
}
