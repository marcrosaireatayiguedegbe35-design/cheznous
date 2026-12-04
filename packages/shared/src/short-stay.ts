/**
 * Location courte durée (appartements meublés loués à la matinée, à la soirée, à la journée
 * ou en forfaits de plusieurs jours). Contact direct uniquement : aucune réservation ni
 * aucun paiement en ligne (R1).
 */
export type RateCode = 'morning' | 'evening' | 'day' | 'package';

export interface StayRate {
  code: RateCode;
  price: number; // FCFA, entier
  days?: number; // forfaits : nombre de jours (2 à 30)
  start?: string; // créneaux (matinée / soirée) : HH:MM
  end?: string;
}

/** Horaires proposés par défaut (modifiables par l'annonceur). */
export const DEFAULT_SLOT_HOURS = {
  morning: { start: '08:00', end: '13:00' },
  evening: { start: '18:00', end: '23:00' },
} as const;

const MAX_PRICE = 10_000_000;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export type RatesResult = { ok: true; minPrice: number } | { ok: false; error: string };

export function validateRates(rates: StayRate[] | undefined): RatesResult {
  if (!Array.isArray(rates) || rates.length === 0) return { ok: false, error: 'rates_required' };
  if (rates.length > 8) return { ok: false, error: 'rates_too_many' };
  const seen = new Set<string>();
  for (const r of rates) {
    if (!['morning', 'evening', 'day', 'package'].includes(r.code))
      return { ok: false, error: 'rate_code_invalid' };
    if (!Number.isInteger(r.price) || r.price <= 0 || r.price > MAX_PRICE)
      return { ok: false, error: 'rate_price_invalid' };
    const key = r.code === 'package' ? `package:${r.days}` : r.code;
    if (seen.has(key)) return { ok: false, error: 'rate_duplicate' };
    seen.add(key);
    if (r.code === 'package') {
      if (!Number.isInteger(r.days) || (r.days as number) < 2 || (r.days as number) > 30) {
        return { ok: false, error: 'package_days_invalid' };
      }
    }
    if (r.code === 'morning' || r.code === 'evening') {
      if (r.start || r.end) {
        if (!r.start || !r.end || !HHMM.test(r.start) || !HHMM.test(r.end) || r.start >= r.end) {
          return { ok: false, error: 'slot_hours_invalid' };
        }
      }
    }
  }
  return { ok: true, minPrice: Math.min(...rates.map((r) => r.price)) };
}

/** Dates (AAAA-MM-JJ) comprises entre deux bornes, bornes incluses (31 jours maximum). */
export function expandDates(from: string, to: string): string[] | null {
  const ok = (s: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
  if (!ok(from) || !ok(to) || to < from) return null;
  const out: string[] = [];
  for (
    let d = new Date(`${from}T00:00:00Z`);
    d <= new Date(`${to}T00:00:00Z`);
    d = new Date(d.getTime() + 86_400_000)
  ) {
    out.push(d.toISOString().slice(0, 10));
    if (out.length > 31) return null;
  }
  return out;
}

/** Nettoie une liste de dates indisponibles : format valide, uniques, triées. */
export function normalizeBlockedDates(dates: string[]): string[] | null {
  if (!Array.isArray(dates) || dates.length > 366) return null;
  const ok = dates.every(
    (s) =>
      typeof s === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(s) &&
      !Number.isNaN(Date.parse(`${s}T00:00:00Z`)),
  );
  return ok ? [...new Set(dates)].sort() : null;
}

// ---------------------------------------------------------------------------
// Occupation du calendrier (demandes de réservation SANS paiement)
// Une journée a deux parties : matinée (am) et soirée (pm).
//  - matinée  → am du jour ; soirée → pm du jour ; journée → am + pm ;
//  - forfait de N jours → am + pm pendant N jours consécutifs.
// Une matinée et une soirée du même jour sont compatibles ; la journée bloque les deux.
// ---------------------------------------------------------------------------

export const isValidDate = (s: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

export const addDays = (date: string, n: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function findRate(
  rates: StayRate[] | undefined,
  code: string,
  days?: number,
): StayRate | undefined {
  return (rates ?? []).find((r) => r.code === code && (code !== 'package' || r.days === days));
}

/** Dernier jour du séjour (inclus) : forfait de N jours = N jours à partir de l'arrivée. */
export function endDateOf(rate: Pick<StayRate, 'code' | 'days'>, startDate: string): string {
  return rate.code === 'package' ? addDays(startDate, (rate.days ?? 1) - 1) : startDate;
}

/** Parties de journée occupées, sous la forme « AAAA-MM-JJ:am » / « AAAA-MM-JJ:pm ». */
export function occupancyOf(rate: Pick<StayRate, 'code' | 'days'>, startDate: string): string[] {
  if (rate.code === 'morning') return [`${startDate}:am`];
  if (rate.code === 'evening') return [`${startDate}:pm`];
  const n = rate.code === 'package' ? (rate.days ?? 1) : 1;
  return Array.from({ length: n }, (_, i) => addDays(startDate, i)).flatMap((d) => [
    `${d}:am`,
    `${d}:pm`,
  ]);
}

/** Dates marquées occupées par l'hôte : les deux parties de chaque jour. */
export const blockedParts = (dates: string[]): string[] =>
  dates.flatMap((d) => [`${d}:am`, `${d}:pm`]);

export function hasConflict(occupied: Iterable<string>, wanted: string[]): boolean {
  const set = new Set(occupied);
  return wanted.some((p) => set.has(p));
}

/** Jours dont le matin ET le soir sont pris (sert à la recherche par dates). */
export function fullyBookedDates(parts: Iterable<string>): string[] {
  const set = new Set(parts);
  return [...new Set([...set].map((p) => p.slice(0, 10)))]
    .filter((d) => set.has(`${d}:am`) && set.has(`${d}:pm`))
    .sort();
}
