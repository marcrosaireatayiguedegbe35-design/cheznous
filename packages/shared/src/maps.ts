/// <reference lib="dom" />
/**
 * Liens Google Maps fournis par les annonceurs.
 * Fonctions pures : validation de l'hôte (liste blanche) et extraction des coordonnées.
 * Les liens courts (maps.app.goo.gl) doivent être résolus côté serveur avant extraction.
 */
export type LatLng = { lat: number; lng: number };

const FULL_HOSTS = [
  'google.com',
  'www.google.com',
  'maps.google.com',
  'google.fr',
  'www.google.fr',
  'google.bj',
  'www.google.bj',
];
const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'g.co'];

export function parseUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

/** Lien court à résoudre (redirection) avant extraction. */
export function isShortMapsLink(raw: string): boolean {
  const u = parseUrl(raw);
  return !!u && SHORT_HOSTS.includes(u.hostname);
}

/** Hôte autorisé : Google Maps uniquement (jamais d'autre domaine, même en redirection). */
export function isMapsUrl(raw: string): boolean {
  const u = parseUrl(raw);
  if (!u) return false;
  if (SHORT_HOSTS.includes(u.hostname)) return true;
  if (!FULL_HOSTS.includes(u.hostname)) return false;
  return u.hostname === 'maps.google.com' || u.pathname.startsWith('/maps');
}

function valid(lat: number, lng: number): LatLng | null {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

/** Extrait les coordonnées d'un lien Google Maps complet (formes @lat,lng · !3d!4d · q= · ll= · query=). */
export function coordsFromMapsUrl(raw: string): LatLng | null {
  const u = parseUrl(raw);
  if (!u || !isMapsUrl(raw)) return null;
  const full = decodeURIComponent(u.pathname + u.search);
  // Les marqueurs !3d…!4d… désignent le lieu lui-même (prioritaires sur @, qui est le centre de la vue)
  const place = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(full);
  if (place) return valid(Number(place[1]), Number(place[2]));
  for (const key of ['q', 'query', 'll', 'destination']) {
    const v = u.searchParams.get(key);
    const m = v && /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(v);
    if (m) return valid(Number(m[1]), Number(m[2]));
  }
  const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(full);
  if (at) return valid(Number(at[1]), Number(at[2]));
  return null;
}

/** Adresse d'intégration (iframe) sans clé d'API, à partir de coordonnées. */
export function embedUrl(p: LatLng): string {
  return `https://maps.google.com/maps?q=${p.lat},${p.lng}&z=17&output=embed`;
}

/** Lien d'itinéraire vers des coordonnées, depuis une position de départ si on la connaît. */
export function directionsUrl(to: LatLng, from?: LatLng): string {
  const origin = from ? `&origin=${from.lat},${from.lng}` : '';
  return `https://www.google.com/maps/dir/?api=1${origin}&destination=${to.lat},${to.lng}&travelmode=driving`;
}

/** Itinéraire intégré (iframe, sans clé d'API) entre deux points. */
export function routeEmbedUrl(from: LatLng, to: LatLng): string {
  return `https://maps.google.com/maps?saddr=${from.lat},${from.lng}&daddr=${to.lat},${to.lng}&output=embed`;
}

/** Distance à vol d'oiseau en kilomètres (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
