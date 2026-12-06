type Scaled = { int: bigint; scale: number };

export function isPositiveDecimal(value: string): boolean {
  return /^\d+(\.\d+)?$/.test(value) && /[1-9]/.test(value);
}

/**
 * Latest valid USDT composite, in fiat per 1 USDT.
 * Invalid or missing pairs return null so the form stays blank for a manual price.
 */
export function referenceUnitPrice(quotes: unknown, currency: string): string | null {
  if (!quotes || typeof quotes !== 'object') {
    return null;
  }
  const rates = (quotes as { rates?: unknown }).rates;
  if (!rates || typeof rates !== 'object') {
    return null;
  }
  const row = (rates as Record<string, { rate?: unknown; is_valid?: unknown }>)[
    currency.toUpperCase()
  ];
  if (!row || (row.is_valid !== true && row.is_valid !== 1)) {
    return null;
  }
  const rate = typeof row.rate === 'string' ? row.rate.trim() : '';
  return isPositiveDecimal(rate) ? rate : null;
}

/** Keep a trailing dot while the person is still typing "10." */
function liveDecimal(value: string): string {
  const trimmed = value.trim();
  return /^\d+\.$/.test(trimmed) ? trimmed.slice(0, -1) : trimmed;
}

/** Fiat amount divided by the unit price, rounded half-up to USDT's 6 decimals. */
export function suggestUsdt(fiat: string, unitPrice: string | null): string | null {
  const amount = liveDecimal(fiat);
  if (!unitPrice || !isPositiveDecimal(amount)) {
    return null;
  }
  const usdt = divideDecimal(amount, unitPrice, 6);
  return usdt && isPositiveDecimal(usdt) ? usdt : null;
}

export function impliedUnitPrice(fiat: string, usdt: string): string | null {
  const fiatAmount = liveDecimal(fiat);
  const usdtAmount = liveDecimal(usdt);
  if (!isPositiveDecimal(fiatAmount) || !isPositiveDecimal(usdtAmount)) {
    return null;
  }
  const price = divideDecimal(fiatAmount, usdtAmount, 6);
  return price && isPositiveDecimal(price) ? price : null;
}

/** Token amount times unit price, rounded half-up to cents. */
export function fiatTotal(amount: string, unitPrice: string): string | null {
  const tokens = liveDecimal(amount);
  const price = liveDecimal(unitPrice);
  if (!isPositiveDecimal(tokens) || !isPositiveDecimal(price)) {
    return null;
  }
  const total = multiplyDecimal(tokens, price, 2);
  return total && isPositiveDecimal(total) ? total : null;
}

export function divideDecimal(
  numerator: string,
  denominator: string,
  scale: number,
): string | null {
  const n = parseScaled(numerator);
  const d = parseScaled(denominator);
  if (!n || !d || d.int === 0n) {
    return null;
  }
  const num = n.int * 10n ** BigInt(d.scale + scale);
  const den = d.int * 10n ** BigInt(n.scale);
  const rounded = (num + den / 2n) / den;
  return formatScaled(rounded, scale, true);
}

export function multiplyDecimal(left: string, right: string, scale: number): string | null {
  const a = parseScaled(left);
  const b = parseScaled(right);
  if (!a || !b) {
    return null;
  }
  const product = a.int * b.int;
  const productScale = a.scale + b.scale;
  const rounded =
    productScale >= scale
      ? (() => {
          const factor = 10n ** BigInt(productScale - scale);
          return (product + factor / 2n) / factor;
        })()
      : product * 10n ** BigInt(scale - productScale);
  return formatScaled(rounded, scale, false);
}

function parseScaled(value: string): Scaled | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const fraction = match[2] ?? '';
  const digits = (match[1] + fraction).replace(/^0+/, '') || '0';
  return { int: BigInt(digits), scale: fraction.length };
}

function formatScaled(value: bigint, scale: number, trim: boolean): string {
  const text = value.toString().padStart(scale + 1, '0');
  const whole = text.slice(0, text.length - scale) || '0';
  const fraction = scale === 0 ? '' : text.slice(text.length - scale);
  const shown = trim ? fraction.replace(/0+$/, '') : fraction;
  return shown ? `${whole}.${shown}` : whole;
}
