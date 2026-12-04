import { formatMoney, type StayRate } from '@plateforme/shared';
import { t } from './i18n';

/** Libellé d'un tarif de courte durée (matinée, soirée, journée, forfait N jours). */
export function rateTitle(r: StayRate): string {
  return r.code === 'package'
    ? t('stay.rate.package', { n: r.days ?? 0 })
    : t(`stay.rate.${r.code}`);
}
export const rateHours = (r: StayRate) =>
  r.start && r.end ? t('stay.hours', { start: r.start, end: r.end }) : '';

/** Ordre d'affichage : matinée, soirée, journée, puis forfaits par durée. */
export function sortRates(rates: StayRate[]): StayRate[] {
  const order = { morning: 0, evening: 1, day: 2, package: 3 } as const;
  return [...rates].sort((a, b) => order[a.code] - order[b.code] || (a.days ?? 0) - (b.days ?? 0));
}
export { formatMoney };
