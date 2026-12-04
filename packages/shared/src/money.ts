import { getCountry } from './countries';

const NBSP = ' ';

/**
 * Formate un montant selon la devise du pays : « 85 000 FCFA ».
 * Les montants sont des entiers (unité mineure = unité pour le FCFA).
 */
export function formatMoney(amount: number, countryCode = 'BJ'): string {
  const country = getCountry(countryCode);
  if (!Number.isFinite(amount)) throw new Error('Montant invalide');
  if (country.currencyDecimals === 0 && !Number.isInteger(amount)) {
    throw new Error(`Le montant doit être entier pour ${country.currency}`);
  }
  const negative = amount < 0;
  const digits = Math.abs(amount).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${negative ? '-' : ''}${grouped}${NBSP}${country.currencyLabel}`;
}
