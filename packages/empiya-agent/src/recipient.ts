/**
 * Recipient checks for the agent tools.
 * Network auto-detect matches resources/js/lib/msisdn.ts and is Zambia-only.
 * A parsed number is not approval to pay it.
 */

const COUNTRY_DIAL_CODES: Array<{ iso3: string; dial: string }> = [
  { iso3: 'COD', dial: '243' },
  { iso3: 'ETH', dial: '251' },
  { iso3: 'KEN', dial: '254' },
  { iso3: 'TZA', dial: '255' },
  { iso3: 'UGA', dial: '256' },
  { iso3: 'MOZ', dial: '258' },
  { iso3: 'ZMB', dial: '260' },
  { iso3: 'ZWE', dial: '263' },
  { iso3: 'MWI', dial: '265' },
  { iso3: 'LSO', dial: '266' },
  { iso3: 'SSD', dial: '211' },
  { iso3: 'NGA', dial: '234' },
  { iso3: 'GHA', dial: '233' },
  { iso3: 'CIV', dial: '225' },
  { iso3: 'SEN', dial: '221' },
  { iso3: 'SLE', dial: '232' },
  { iso3: 'LBR', dial: '231' },
  { iso3: 'MLI', dial: '223' },
  { iso3: 'BFA', dial: '226' },
  { iso3: 'BEN', dial: '229' },
  { iso3: 'CMR', dial: '237' },
  { iso3: 'GAB', dial: '241' },
  { iso3: 'COG', dial: '242' },
  { iso3: 'RWA', dial: '250' },
].sort((left, right) => right.dial.length - left.dial.length);

const ZAMBIA_PREFIX_TO_METHOD: Array<{ prefixes: string[]; slug: string; label: string }> = [
  { prefixes: ['96', '76'], slug: 'mtn-momo-zmb', label: 'MTN MoMo' },
  { prefixes: ['97', '77'], slug: 'airtel-money-zmb', label: 'Airtel Money' },
  { prefixes: ['95', '75'], slug: 'zamtel-kwacha-zmb', label: 'Zamtel Kwacha' },
];

export type RecipientValidation = {
  valid: boolean;
  ready_for_payout: boolean;
  e164: string | null;
  country_iso3: string | null;
  national: string | null;
  network_slug: string | null;
  network_label: string | null;
  reason: string | null;
};

export function validateRecipient(phone: string, countryIso3?: string): RecipientValidation {
  const requested = countryIso3?.trim().toUpperCase() || null;
  if (requested && !/^[A-Z]{3}$/.test(requested)) {
    return invalid('country_iso3 must be a 3-letter code.');
  }

  const e164 = toE164Digits(phone, requested ?? 'ZMB');
  if (e164.length < 10) {
    return invalid('Phone number is too short.');
  }

  const detected = COUNTRY_DIAL_CODES.find(row => e164.startsWith(row.dial)) ?? null;
  if (!detected) {
    return invalid('Phone number is not in a supported market.');
  }
  if (requested && requested !== detected.iso3) {
    return invalid(`Phone number is a ${detected.iso3} number, not ${requested}.`);
  }

  const national = e164.slice(detected.dial.length);
  if (detected.iso3 !== 'ZMB') {
    return {
      valid: true,
      ready_for_payout: false,
      e164: `+${e164}`,
      country_iso3: detected.iso3,
      national,
      network_slug: null,
      network_label: null,
      reason: 'Country matched. Network auto-detect is Zambia-only, so this number is not ready for an unattended payout.',
    };
  }

  const prefix = national.slice(0, 2);
  const network = ZAMBIA_PREFIX_TO_METHOD.find(row => row.prefixes.includes(prefix));
  if (!network || national.length !== 9) {
    return {
      valid: false,
      ready_for_payout: false,
      e164: `+${e164}`,
      country_iso3: 'ZMB',
      national,
      network_slug: null,
      network_label: null,
      reason: 'Zambian number did not match an MTN, Airtel, or Zamtel prefix.',
    };
  }

  return {
    valid: true,
    ready_for_payout: true,
    e164: `+${e164}`,
    country_iso3: 'ZMB',
    national,
    network_slug: network.slug,
    network_label: network.label,
    reason: null,
  };
}

function invalid(reason: string): RecipientValidation {
  return {
    valid: false,
    ready_for_payout: false,
    e164: null,
    country_iso3: null,
    national: null,
    network_slug: null,
    network_label: null,
    reason,
  };
}

function toE164Digits(input: string, defaultCountryIso3: string): string {
  let digits = input.replace(/\D/g, '');
  if (!digits) {
    return '';
  }
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (defaultCountryIso3 === 'ZMB' && digits.startsWith('0') && digits.length === 10) {
    return `260${digits.slice(1)}`;
  }
  if (defaultCountryIso3 === 'ZMB' && digits.length === 9 && /^[79]/.test(digits)) {
    return `260${digits}`;
  }
  return digits;
}
