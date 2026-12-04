import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  canBoost,
  findDiscriminatoryTerms,
  findExternalContacts,
  generateRef,
  interleaveSponsored,
  validateAdvance,
  validateColivingProfile,
  validateIntermediaryFees,
} from './index';

const housing = { country: 'BJ', category: 'housing' };

describe('R5 avance', () => {
  it("accepte 3 mois, refuse 4 mois pour l'habitation", () => {
    expect(validateAdvance(DEFAULT_RULES, 3, housing).ok).toBe(true);
    expect(validateAdvance(DEFAULT_RULES, 4, housing)).toEqual({
      ok: false,
      error: 'advance_exceeds_max:3',
    });
  });
  it('pas de plafond pour un local professionnel', () => {
    expect(validateAdvance(DEFAULT_RULES, 12, { country: 'BJ', category: 'pro' }).ok).toBe(true);
  });
});

describe("R6 frais d'intermédiaire", () => {
  it("un particulier n'a pas besoin de frais", () => {
    expect(validateIntermediaryFees('individual', undefined).ok).toBe(true);
  });
  it('un intermédiaire doit déclarer visite et commission', () => {
    expect(validateIntermediaryFees('intermediary', undefined).ok).toBe(false);
    expect(validateIntermediaryFees('intermediary', { visitFee: { free: true } }).ok).toBe(false);
    expect(
      validateIntermediaryFees('intermediary', {
        visitFee: { free: false, amount: 2000 },
        commission: { none: false, months: 1 },
      }).ok,
    ).toBe(true);
    expect(
      validateIntermediaryFees('intermediary', {
        visitFee: { free: true },
        commission: { none: true },
      }).ok,
    ).toBe(true);
  });
});

describe('R8 colocation', () => {
  it('accepte uniquement des champs fermés', () => {
    const ok = { housingGender: 'mixed', status: 'student', smoker: 'no', pets: 'no' };
    expect(validateColivingProfile(ok)).toBe(true);
    expect(validateColivingProfile({ ...ok, origin: 'x' })).toBe(false);
    expect(validateColivingProfile({ ...ok, status: 'libre' })).toBe(false);
  });
  it('détecte les termes discriminatoires', () => {
    expect(findDiscriminatoryTerms('Réservé aux musulmans')).toContain('musulman');
    expect(findDiscriminatoryTerms('Réservé musulmane')).toContain('musulmane');
    expect(findDiscriminatoryTerms('Pas de Nigérian svp')).toContain('pas de nigerian');
    expect(findDiscriminatoryTerms('Belle chambre calme')).toEqual([]);
  });
});

describe('numéros et liens dans le texte', () => {
  it('détecte', () => {
    expect(findExternalContacts('Appelez 01 97 12 34 56').phones).toBe(true);
    expect(findExternalContacts('voir wa.me/22997000000').links).toBe(true);
    expect(findExternalContacts('3 chambres, 2 douches').phones).toBe(false);
  });
});

describe('référence et boost', () => {
  it('génère une référence lisible', () => {
    expect(generateRef('CTN')).toMatch(/^CTN-[A-HJKMNP-Z2-9]{5}$/);
  });
  const base = {
    status: 'published',
    expiresAt: new Date(Date.now() + 86_400_000),
    ownerPhoneVerified: true,
    openReports: 0,
  };
  it('R17 : refuse les annonces non éligibles', () => {
    expect(canBoost(base).ok).toBe(true);
    expect(canBoost({ ...base, status: 'hidden' }).ok).toBe(false);
    expect(canBoost({ ...base, status: 'expired' }).ok).toBe(false);
    expect(canBoost({ ...base, expiresAt: new Date(Date.now() - 1) }).ok).toBe(false);
    expect(canBoost({ ...base, openReports: 1 }).ok).toBe(false);
    expect(canBoost({ ...base, ownerPhoneVerified: false }).ok).toBe(false);
  });
});

describe('R18 sponsorisés', () => {
  const organic = Array.from({ length: 12 }, (_, i) => ({ id: `o${i}` }));
  const sponsored = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}` }));
  it('au plus 1 sponsorisé pour 5 résultats, toujours marqué', () => {
    const out = interleaveSponsored(organic, sponsored, { sponsored: 1, per: 5 });
    for (let i = 0; i < out.length; i += 5) {
      expect(out.slice(i, i + 5).filter((x) => x.sponsored).length).toBeLessThanOrEqual(1);
    }
    expect(out.filter((x) => x.sponsored).every((x) => x.id.startsWith('s'))).toBe(true);
    expect(out.filter((x) => !x.sponsored)).toHaveLength(12);
  });
});
