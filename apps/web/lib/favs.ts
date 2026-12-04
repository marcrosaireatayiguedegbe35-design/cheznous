import { api } from './api';

const KEY = 'plateforme.favs';
export const localFavs = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
};
export const setLocalFavs = (v: string[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* stockage indisponible : ignoré */
  }
};
/** Fusionne les favoris du visiteur dans son compte à la connexion. */
export async function mergeFavs() {
  const ids = localFavs();
  if (!ids.length) return;
  try {
    await api('/favorites/merge', { body: { listingIds: ids } });
    setLocalFavs([]);
  } catch {
    /* sera retenté à la prochaine connexion */
  }
}
