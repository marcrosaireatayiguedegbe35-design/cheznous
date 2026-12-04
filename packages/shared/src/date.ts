import { getCountry } from './countries';

/** Date au format jj/mm/aaaa dans le fuseau du pays. */
export function formatDate(date: Date, countryCode = 'BJ'): string {
  const { timezone } = getCountry(countryCode);
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: timezone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')}`;
}
