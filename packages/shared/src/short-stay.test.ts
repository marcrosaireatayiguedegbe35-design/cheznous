import { describe, expect, it } from 'vitest';
import { expandDates, normalizeBlockedDates, validateRates } from './index';

describe('tarifs courte durée', () => {
  it('accepte matinée, soirée, journée et forfaits 2 et 3 jours', () => {
    const r = validateRates([
      { code: 'morning', price: 8000, start: '08:00', end: '13:00' },
      { code: 'evening', price: 10000, start: '18:00', end: '23:00' },
      { code: 'day', price: 18000 },
      { code: 'package', days: 2, price: 33000 },
      { code: 'package', days: 3, price: 48000 },
    ]);
    expect(r).toEqual({ ok: true, minPrice: 8000 });
  });
  it('refuse les tarifs absents, doublons et valeurs invalides', () => {
    expect(validateRates([])).toEqual({ ok: false, error: 'rates_required' });
    expect(validateRates(undefined).ok).toBe(false);
    expect(validateRates([{ code: 'day', price: 0 }]).ok).toBe(false);
    expect(validateRates([{ code: 'day', price: 10.5 }]).ok).toBe(false);
    expect(
      validateRates([
        { code: 'day', price: 1000 },
        { code: 'day', price: 2000 },
      ]).ok,
    ).toBe(false);
    expect(validateRates([{ code: 'package', price: 5000, days: 1 }]).ok).toBe(false);
    expect(
      validateRates([
        { code: 'package', price: 5000, days: 2 },
        { code: 'package', price: 6000, days: 2 },
      ]).ok,
    ).toBe(false);
  });
  it('vérifie les horaires des créneaux', () => {
    expect(validateRates([{ code: 'morning', price: 5000, start: '13:00', end: '08:00' }]).ok).toBe(
      false,
    );
    expect(validateRates([{ code: 'evening', price: 5000, start: '25:00', end: '26:00' }]).ok).toBe(
      false,
    );
    expect(validateRates([{ code: 'morning', price: 5000 }]).ok).toBe(true); // horaires par défaut
  });
});

describe('dates', () => {
  it('développe une période', () => {
    expect(expandDates('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(expandDates('2026-12-05', '2026-12-01')).toBeNull();
    expect(expandDates('2026-01-01', '2026-03-01')).toBeNull(); // trop long
    expect(expandDates('abc', '2026-01-01')).toBeNull();
  });
  it('normalise les dates indisponibles', () => {
    expect(normalizeBlockedDates(['2026-12-05', '2026-12-03', '2026-12-05'])).toEqual([
      '2026-12-03',
      '2026-12-05',
    ]);
    expect(normalizeBlockedDates(['pas une date'])).toBeNull();
  });
});

import {
  blockedParts,
  endDateOf,
  findRate,
  fullyBookedDates,
  hasConflict,
  occupancyOf,
} from './index';

describe('occupation du calendrier', () => {
  const morning = { code: 'morning' as const };
  const evening = { code: 'evening' as const };
  const day = { code: 'day' as const };
  it('calcule la fin et les parties occupées', () => {
    expect(endDateOf({ code: 'package', days: 3 }, '2027-03-10')).toBe('2027-03-12');
    expect(endDateOf(day, '2027-03-10')).toBe('2027-03-10');
    expect(occupancyOf(morning, '2027-03-10')).toEqual(['2027-03-10:am']);
    expect(occupancyOf({ code: 'package', days: 2 }, '2027-03-10')).toEqual([
      '2027-03-10:am',
      '2027-03-10:pm',
      '2027-03-11:am',
      '2027-03-11:pm',
    ]);
  });
  it('matinée et soirée du même jour sont compatibles, la journée bloque les deux', () => {
    const booked = occupancyOf(morning, '2027-03-10');
    expect(hasConflict(booked, occupancyOf(evening, '2027-03-10'))).toBe(false);
    expect(hasConflict(booked, occupancyOf(morning, '2027-03-10'))).toBe(true);
    expect(hasConflict(booked, occupancyOf(day, '2027-03-10'))).toBe(true);
    expect(hasConflict(occupancyOf(day, '2027-03-10'), occupancyOf(evening, '2027-03-10'))).toBe(
      true,
    );
    expect(
      hasConflict(
        occupancyOf({ code: 'package', days: 3 }, '2027-03-09'),
        occupancyOf(evening, '2027-03-11'),
      ),
    ).toBe(true);
    expect(
      hasConflict(
        occupancyOf({ code: 'package', days: 3 }, '2027-03-09'),
        occupancyOf(day, '2027-03-12'),
      ),
    ).toBe(false);
  });
  it("les dates bloquées par l'hôte occupent toute la journée", () => {
    expect(hasConflict(blockedParts(['2027-03-10']), occupancyOf(evening, '2027-03-10'))).toBe(
      true,
    );
  });
  it('liste les jours complets et retrouve un tarif', () => {
    expect(fullyBookedDates(['2027-03-10:am', '2027-03-10:pm', '2027-03-11:am'])).toEqual([
      '2027-03-10',
    ]);
    const rates = [
      { code: 'package' as const, days: 3, price: 5000 },
      { code: 'day' as const, price: 2000 },
    ];
    expect(findRate(rates, 'package', 3)?.price).toBe(5000);
    expect(findRate(rates, 'package', 2)).toBeUndefined();
    expect(findRate(rates, 'day')?.price).toBe(2000);
  });
});
