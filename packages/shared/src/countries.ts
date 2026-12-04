import type { Locale } from './i18n';

/**
 * Configuration d'un pays. Tout ce qui varie d'un pays à l'autre est une donnée,
 * jamais du code en dur dans les modules métiers.
 */
export interface CountryConfig {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  currency: string; // ISO 4217
  currencyLabel: string; // libellé affiché (ex. FCFA)
  currencyDecimals: number;
  defaultLocale: Locale;
  locales: Locale[];
  timezone: string; // IANA
  dialCode: string; // sans le +
  active: boolean;
}

export const COUNTRIES: Record<string, CountryConfig> = {
  BJ: {
    code: 'BJ',
    name: 'Bénin',
    currency: 'XOF',
    currencyLabel: 'FCFA',
    currencyDecimals: 0,
    defaultLocale: 'fr',
    locales: ['fr'],
    timezone: 'Africa/Porto-Novo',
    dialCode: '229',
    active: true,
  },
};

export function getCountry(code: string): CountryConfig {
  const country = COUNTRIES[code.toUpperCase()];
  if (!country) throw new Error(`Pays inconnu : ${code}`);
  return country;
}

/** Villes du Bénin (code = préfixe de référence d'annonce ; coordonnées du centre, indicatives). */
export interface BeninCity {
  name: string;
  slug: string;
  code: string;
  lat: number;
  lng: number;
}

export const BENIN_CITIES: BeninCity[] = (
  [
    ['Cotonou', 'CTN', 6.3654, 2.4183],
    ['Abomey-Calavi', 'ABC', 6.4485, 2.3556],
    ['Porto-Novo', 'PNV', 6.4969, 2.6289],
    ['Parakou', 'PKU', 9.3372, 2.6303],
    ['Sèmè-Kpodji', 'SMK', 6.3833, 2.6],
    ['Ouidah', 'OUI', 6.3629, 2.0852],
    ['Allada', 'ALL', 6.6653, 2.1514],
    ['Bohicon', 'BOH', 7.1782, 2.0667],
    ['Abomey', 'ABM', 7.1829, 1.9912],
    ['Lokossa', 'LOK', 6.6386, 1.7167],
    ['Comè', 'COM', 6.4065, 1.8833],
    ['Djougou', 'DJG', 9.7085, 1.666],
    ['Natitingou', 'NAT', 10.3042, 1.3796],
    ['Kandi', 'KAN', 11.134, 2.9386],
    ['Malanville', 'MAL', 11.8683, 3.3856],
    ['Savalou', 'SAV', 7.9281, 1.9758],
    ['Dassa-Zoumè', 'DAS', 7.7482, 2.1846],
    ['Pobè', 'POB', 6.9803, 2.6694],
    ['Sakété', 'SAK', 6.7378, 2.6573],
    ['Aplahoué', 'APL', 6.9333, 1.6833],
    ['Nikki', 'NIK', 9.9401, 3.2105],
    ['Tanguiéta', 'TAN', 10.6217, 1.2646],
    ['Savè', 'SVE', 8.0333, 2.4833],
    ['Kétou', 'KET', 7.3583, 2.6],
  ] as [string, string, number, number][]
).map(([name, code, lat, lng]) => ({
  name,
  code,
  lat,
  lng,
  slug: name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, ''),
}));

/** Ville la plus proche d'une position (à vol d'oiseau). */
export function nearestCity(p: { lat: number; lng: number }): BeninCity {
  const d = (c: BeninCity) =>
    (c.lat - p.lat) ** 2 + ((c.lng - p.lng) * Math.cos((p.lat * Math.PI) / 180)) ** 2;
  return BENIN_CITIES.reduce((best, c) => (d(c) < d(best) ? c : best));
}
