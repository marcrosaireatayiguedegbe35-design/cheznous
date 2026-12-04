/**
 * Règles métier paramétrables (BusinessRule). Une règle est une donnée :
 * valeur par pays et/ou catégorie, avec repli sur '*'.
 * Les valeurs par défaut ci-dessous sont des PROPOSITIONS (crochets du cahier
 * des charges) à valider ; elles seront chargées en base au lot 2.
 */
export type RuleKey =
  | 'max_advance_months'
  | 'listing_ttl_days'
  | 'freshness_reminder_days'
  | 'sponsored_ratio'
  | 'approx_radius_m'
  | 'photos_min'
  | 'photos_max'
  | 'video_max_seconds'
  | 'phone_reveal_daily_limit'
  | 'phone_reveal_captcha_threshold'
  | 'contact_followup_days'
  | 'id_copy_retention_days'
  | 'stay_request_ttl_hours';

export interface RuleEntry {
  country: string; // code pays ou '*'
  category: string; // code catégorie ou '*'
  key: RuleKey;
  value: unknown;
}

export const DEFAULT_RULES: RuleEntry[] = [
  // R5 : plafond d'avance, habitation uniquement (pas de règle pour locaux pro)
  { country: 'BJ', category: 'housing', key: 'max_advance_months', value: 3 },
  { country: 'BJ', category: 'room_coliving', key: 'max_advance_months', value: 3 },
  // R12 / R13
  { country: '*', category: '*', key: 'listing_ttl_days', value: 30 },
  { country: '*', category: '*', key: 'freshness_reminder_days', value: [14, 25] },
  // R18 : 1 sponsorisé pour 5 résultats
  { country: '*', category: '*', key: 'sponsored_ratio', value: { sponsored: 1, per: 5 } },
  // R20
  { country: '*', category: '*', key: 'approx_radius_m', value: 300 },
  { country: '*', category: '*', key: 'photos_min', value: 3 },
  { country: '*', category: '*', key: 'photos_max', value: 15 },
  { country: '*', category: '*', key: 'video_max_seconds', value: 60 },
  // R23 : valeurs à définir (non précisées dans le cahier des charges)
  { country: '*', category: '*', key: 'phone_reveal_daily_limit', value: 20 },
  { country: '*', category: '*', key: 'phone_reveal_captcha_threshold', value: 5 },
  { country: '*', category: '*', key: 'contact_followup_days', value: 3 },
  { country: '*', category: '*', key: 'id_copy_retention_days', value: 7 },
  // Délai de réponse d'un hôte à une demande de réservation (au-delà : expirée)
  { country: '*', category: '*', key: 'stay_request_ttl_hours', value: 24 },
];

export class RuleNotFoundError extends Error {
  constructor(key: string, country: string, category: string) {
    super(`Aucune règle « ${key} » pour pays=${country}, catégorie=${category}`);
  }
}

/**
 * Résout une règle : la plus spécifique l'emporte
 * (pays+catégorie > pays > catégorie > global).
 */
export function resolveRule<T>(
  rules: RuleEntry[],
  key: RuleKey,
  ctx: { country: string; category: string },
): T {
  let best: { score: number; value: unknown } | undefined;
  for (const r of rules) {
    if (r.key !== key) continue;
    const countryMatch = r.country === ctx.country;
    const categoryMatch = r.category === ctx.category;
    if (!(countryMatch || r.country === '*') || !(categoryMatch || r.category === '*')) continue;
    const score = (countryMatch ? 2 : 0) + (categoryMatch ? 1 : 0);
    if (!best || score > best.score) best = { score, value: r.value };
  }
  if (!best) throw new RuleNotFoundError(key, ctx.country, ctx.category);
  return best.value as T;
}

/** Vrai si une règle existe (ex. le plafond d'avance n'existe pas pour les locaux pro). */
export function hasRule(
  rules: RuleEntry[],
  key: RuleKey,
  ctx: { country: string; category: string },
): boolean {
  try {
    resolveRule(rules, key, ctx);
    return true;
  } catch {
    return false;
  }
}
