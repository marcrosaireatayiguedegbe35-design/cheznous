import { getCountry } from './countries';

export type PhoneResult = { ok: true; e164: string } | { ok: false; reason: 'invalid' };

/**
 * Normalise un numéro en E.164.
 * Bénin (HYPOTHÈSE À VALIDER auprès du fournisseur SMS) : depuis la migration
 * de 2024, les numéros nationaux comptent 10 chiffres et commencent par « 01 ».
 * Un ancien numéro à 8 chiffres est accepté et préfixé de « 01 ».
 */
export function normalizePhone(input: string, countryCode = 'BJ'): PhoneResult {
  const country = getCountry(countryCode);
  let raw = input.replace(/[\s().-]/g, '');
  if (raw.startsWith('+')) raw = raw.slice(1);
  else if (raw.startsWith('00')) raw = raw.slice(2);
  else raw = country.dialCode + raw; // numéro national saisi sans indicatif

  if (!raw.startsWith(country.dialCode) || !/^\d+$/.test(raw))
    return { ok: false, reason: 'invalid' };
  let national = raw.slice(country.dialCode.length);

  if (country.code === 'BJ') {
    if (national.length === 8) national = `01${national}`;
    if (!/^01\d{8}$/.test(national)) return { ok: false, reason: 'invalid' };
  }
  return { ok: true, e164: `+${country.dialCode}${national}` };
}
