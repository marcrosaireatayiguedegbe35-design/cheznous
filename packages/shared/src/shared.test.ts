import { describe, expect, it } from 'vitest';
import {
  nearestCity,
  DEFAULT_RULES,
  MESSAGES,
  createTranslator,
  formatDate,
  formatMoney,
  getCountry,
  hasRule,
  normalizePhone,
  resolveRule,
} from './index';

describe('multi-pays', () => {
  it('expose la configuration du Bénin', () => {
    const bj = getCountry('bj');
    expect(bj.currency).toBe('XOF');
    expect(bj.dialCode).toBe('229');
  });
  it('rejette un pays inconnu', () => {
    expect(() => getCountry('ZZ')).toThrow();
  });
});

describe('formats locaux', () => {
  it('formate les prix en FCFA avec séparateur de milliers', () => {
    expect(formatMoney(85000)).toBe('85 000 FCFA');
    expect(formatMoney(1250000)).toBe('1 250 000 FCFA');
    expect(formatMoney(500)).toBe('500 FCFA');
  });
  it('refuse un montant décimal en FCFA', () => {
    expect(() => formatMoney(10.5)).toThrow();
  });
  it('formate les dates en jj/mm/aaaa', () => {
    expect(formatDate(new Date('2026-03-07T10:00:00Z'))).toBe('07/03/2026');
  });
});

describe('téléphone béninois', () => {
  it('normalise différentes écritures en E.164', () => {
    expect(normalizePhone('+229 01 97 12 34 56')).toEqual({ ok: true, e164: '+2290197123456' });
    expect(normalizePhone('0197123456')).toEqual({ ok: true, e164: '+2290197123456' });
    expect(normalizePhone('97123456')).toEqual({ ok: true, e164: '+2290197123456' });
    expect(normalizePhone('00229 0197123456')).toEqual({ ok: true, e164: '+2290197123456' });
  });
  it('rejette les numéros invalides', () => {
    expect(normalizePhone('12345').ok).toBe(false);
    expect(normalizePhone('abc').ok).toBe(false);
    expect(normalizePhone('+33612345678').ok).toBe(false);
  });
});

describe('règles métier paramétrables', () => {
  const ctx = { country: 'BJ', category: 'housing' };
  it("R5 : plafond d'avance = 3 mois pour l'habitation et la colocation", () => {
    expect(resolveRule<number>(DEFAULT_RULES, 'max_advance_months', ctx)).toBe(3);
    expect(
      resolveRule<number>(DEFAULT_RULES, 'max_advance_months', {
        country: 'BJ',
        category: 'room_coliving',
      }),
    ).toBe(3);
  });
  it('R5 : pas de plafond pour les locaux professionnels', () => {
    expect(hasRule(DEFAULT_RULES, 'max_advance_months', { country: 'BJ', category: 'pro' })).toBe(
      false,
    );
  });
  it("la règle la plus spécifique l'emporte", () => {
    const rules = [
      { country: '*', category: '*', key: 'listing_ttl_days' as const, value: 30 },
      { country: 'BJ', category: '*', key: 'listing_ttl_days' as const, value: 40 },
      { country: 'BJ', category: 'housing', key: 'listing_ttl_days' as const, value: 50 },
    ];
    expect(resolveRule<number>(rules, 'listing_ttl_days', ctx)).toBe(50);
    expect(resolveRule<number>(rules, 'listing_ttl_days', { country: 'BJ', category: 'x' })).toBe(
      40,
    );
    expect(resolveRule<number>(rules, 'listing_ttl_days', { country: 'CI', category: 'x' })).toBe(
      30,
    );
  });
  it('valeurs par défaut R12, R13, R18, R20', () => {
    expect(resolveRule<number>(DEFAULT_RULES, 'listing_ttl_days', ctx)).toBe(30);
    expect(resolveRule<number[]>(DEFAULT_RULES, 'freshness_reminder_days', ctx)).toEqual([14, 25]);
    expect(resolveRule(DEFAULT_RULES, 'sponsored_ratio', ctx)).toEqual({ sponsored: 1, per: 5 });
    expect(resolveRule<number>(DEFAULT_RULES, 'approx_radius_m', ctx)).toBe(300);
  });
});

describe('i18n', () => {
  it('interpole les paramètres', () => {
    const t = createTranslator('fr');
    expect(t('badge.identityVerified', { date: '07/03/2026' })).toBe(
      'Identité vérifiée le 07/03/2026',
    );
  });
  it('renvoie la clé si elle est absente', () => {
    expect(createTranslator('fr')('inconnue.cle')).toBe('inconnue.cle');
  });
  it('R7 : le message de sécurité est présent', () => {
    expect(createTranslator('fr')('safety.neverPayBeforeVisit')).toBe(
      "Ne payez jamais avant d'avoir visité le bien.",
    );
  });
  it('R9 : aucun terme interdit dans les textes (garanti, certifié, 100 % sûr, officiel)', () => {
    const banned = /(garanti|certifi|100\s?%\s?s[uû]r|officiel)/i;
    const offenders = Object.entries(MESSAGES.fr ?? {}).filter(
      ([key, v]) => banned.test(v) && key !== 'home.trust.body',
    );
    expect(offenders).toEqual([]);
  });
});

describe('villes du Bénin', () => {
  it('trouve la ville la plus proche', () => {
    expect(nearestCity({ lat: 6.37, lng: 2.42 }).slug).toBe('cotonou');
    expect(nearestCity({ lat: 9.3, lng: 2.6 }).slug).toBe('parakou');
    expect(nearestCity({ lat: 10.2, lng: 1.4 }).slug).toBe('natitingou');
  });
});
