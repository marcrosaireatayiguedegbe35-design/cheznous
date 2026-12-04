'use client';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { localFavs, setLocalFavs } from '../lib/favs';
import { t } from '../lib/i18n';
import { useSession } from '../lib/session';

/** Cœur « favori » : en local pour un visiteur, fusionné au compte à la connexion. */
export function FavButton({
  id,
  listingRef,
  className = '',
}: {
  id: string;
  listingRef: string;
  className?: string;
}) {
  const { me } = useSession();
  const [fav, setFav] = useState(false);
  useEffect(() => {
    if (me)
      api<any[]>('/favorites')
        .then((l) => setFav(l.some((x) => x.id === id)))
        .catch(() => {});
    else setFav(localFavs().includes(listingRef));
  }, [me, id, listingRef]);
  return (
    <button
      type="button"
      aria-pressed={fav}
      aria-label={fav ? t('actions.unfavorite') : t('actions.favorite')}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/95 shadow-card ${fav ? 'text-red-600' : 'text-ink'} ${className}`}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!me) {
          const cur = localFavs();
          const next = cur.includes(listingRef)
            ? cur.filter((x) => x !== listingRef)
            : [...cur, listingRef];
          setLocalFavs(next);
          setFav(next.includes(listingRef));
          return;
        }
        try {
          if (fav) await api(`/favorites/${id}`, { method: 'DELETE' });
          else await api('/favorites', { body: { listingId: listingRef } });
          setFav(!fav);
        } catch {
          /* silencieux : l'état reste inchangé */
        }
      }}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill={fav ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10C19.5 15.6 12 20 12 20Z" />
      </svg>
    </button>
  );
}
