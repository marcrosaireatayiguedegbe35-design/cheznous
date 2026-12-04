import { type RuleEntry, hasRule, resolveRule } from './rules';

export type ProfileKind = 'individual' | 'intermediary' | 'agency' | 'host';
export const HOUSING_CATEGORIES = ['housing', 'room_coliving'] as const;

export interface Fees {
  visitFee?: { free: boolean; amount?: number };
  commission?: { none: boolean; amount?: number; months?: number };
}

/** R5 : avance/caution en mois, plafonnée par règle (habitation uniquement). */
export function validateAdvance(
  rules: RuleEntry[],
  months: number,
  ctx: { country: string; category: string },
): { ok: true } | { ok: false; error: string } {
  if (!Number.isFinite(months) || months < 0) return { ok: false, error: 'advance_invalid' };
  if (!hasRule(rules, 'max_advance_months', ctx)) return { ok: true };
  const max = resolveRule<number>(rules, 'max_advance_months', ctx);
  if (months > max) return { ok: false, error: `advance_exceeds_max:${max}` };
  return { ok: true };
}

/** R6 : un intermédiaire doit renseigner frais de visite ET commission. */
export function validateIntermediaryFees(
  kind: ProfileKind,
  fees: Fees | undefined,
): { ok: true } | { ok: false; error: string } {
  if (kind !== 'intermediary') return { ok: true };
  const v = fees?.visitFee;
  const c = fees?.commission;
  if (!v || (!v.free && !(typeof v.amount === 'number' && v.amount >= 0)))
    return { ok: false, error: 'visit_fee_required' };
  if (!c || (!c.none && !(typeof c.amount === 'number' || typeof c.months === 'number')))
    return { ok: false, error: 'commission_required' };
  return { ok: true };
}

/** R8 : profil de colocataire = champs fermés uniquement. */
export const COLIVING_PROFILE_FIELDS = {
  housingGender: ['mixed', 'women', 'men'],
  status: ['student', 'worker', 'any'],
  smoker: ['yes', 'no'],
  pets: ['yes', 'no'],
} as const;

export function validateColivingProfile(p: Record<string, unknown> | undefined): boolean {
  if (!p) return false;
  const keys = Object.keys(COLIVING_PROFILE_FIELDS);
  if (Object.keys(p).some((k) => !keys.includes(k))) return false; // aucun champ libre
  return (Object.entries(COLIVING_PROFILE_FIELDS) as [string, readonly string[]][]).every(
    ([k, allowed]) => typeof p[k] === 'string' && allowed.includes(p[k] as string),
  );
}

const DISCRIMINATORY = [
  'ethnie',
  'ethnique',
  'tribu',
  'religion',
  'religieux',
  'musulman',
  'musulmane',
  'chretien',
  'chretienne',
  'catholique',
  'protestant',
  'protestante',
  'animiste',
  'pas d etranger',
  'pas de nigerian',
  'pas de fon',
  'pas de yoruba',
  'uniquement fon',
  'uniquement yoruba',
  'uniquement bariba',
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** R8 : termes discriminatoires (origine, ethnie, religion). Peut produire des faux positifs → révision modérateur. */
export function findDiscriminatoryTerms(text: string): string[] {
  const n = ` ${normalize(text)} `;
  return DISCRIMINATORY.filter((t) => n.includes(` ${t} `) || n.includes(` ${t}s `));
}

/** Numéros de téléphone ou liens externes dans un texte (signal de fraude + blocage de la description). */
export function findExternalContacts(text: string): { phones: boolean; links: boolean } {
  const compact = text.replace(/[\s.\-()]/g, '');
  return {
    phones: /(\+?\d{8,})/.test(compact),
    links: /(https?:\/\/|www\.|wa\.me|t\.me|\b[a-z0-9-]+\.(com|net|org|bj|me)\b)/i.test(text),
  };
}

const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans caractères ambigus
export function generateRef(prefix: string, rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 5; i++) s += REF_ALPHABET[Math.floor(rand() * REF_ALPHABET.length)];
  return `${prefix}-${s}`;
}

/** R9 : badges factuels (libellés datés), jamais de garantie. */
export function availabilityDays(lastConfirmedAt: Date, now = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - lastConfirmedAt.getTime()) / 86_400_000));
}

/** R17 : une annonce ne peut être boostée que si publiée, non expirée, vérifiée niveau 1+ et sans signalement ouvert. */
export function canBoost(listing: {
  status: string;
  expiresAt: Date;
  ownerPhoneVerified: boolean;
  openReports: number;
  now?: Date;
}): { ok: true } | { ok: false; error: string } {
  const now = listing.now ?? new Date();
  if (!listing.ownerPhoneVerified) return { ok: false, error: 'not_verified' };
  if (listing.status !== 'published') return { ok: false, error: 'not_published' };
  if (listing.expiresAt.getTime() <= now.getTime()) return { ok: false, error: 'expired' };
  if (listing.openReports > 0) return { ok: false, error: 'under_review' };
  return { ok: true };
}

/**
 * R18 : insère les résultats sponsorisés dans la liste organique, au plus
 * `sponsored` pour `per` résultats affichés ; chaque sponsorisé est marqué.
 */
export function interleaveSponsored<T>(
  organic: T[],
  sponsored: T[],
  ratio: { sponsored: number; per: number },
): (T & { sponsored?: true })[] {
  const out: (T & { sponsored?: true })[] = [];
  let si = 0;
  let oi = 0;
  while (oi < organic.length) {
    if (out.length % ratio.per < ratio.sponsored && si < sponsored.length) {
      out.push({ ...(sponsored[si++] as T), sponsored: true });
    } else {
      out.push(organic[oi++] as T & { sponsored?: true });
    }
  }
  return out;
}
