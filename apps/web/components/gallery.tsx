'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Icon } from '@plateforme/ui';
import { t } from '../lib/i18n';
import { FavButton } from './fav-button';

const round =
  'absolute grid h-[2.6rem] w-[2.6rem] place-items-center rounded-full bg-white text-ink shadow-[0_2px_10px_rgba(26,18,21,0.2)]';
const arrow =
  'absolute top-1/2 grid h-[2.3rem] w-[2.3rem] -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow-[0_2px_8px_rgba(26,18,21,0.2)]';

/** Galerie plein écran (modèle Carentrix) : photos défilantes, boutons ronds retour / favori / partage, flèches et compteur. */
export function Gallery({
  photos,
  title,
  backHref = '/fr/recherche',
  listingId,
  listingRef,
}: {
  photos: { url: string; thumbUrl?: string }[];
  title: string;
  backHref?: string;
  listingId: string;
  listingRef: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const go = (n: number) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' });
  };
  return (
    <div className="relative bg-chip">
      <div
        ref={ref}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) =>
          setI(Math.round(e.currentTarget.scrollLeft / Math.max(e.currentTarget.clientWidth, 1)))
        }
        aria-label={t('listing.photos')}
      >
        {photos.length === 0 && (
          <div className="grid h-[17.5rem] w-full shrink-0 place-items-center font-bold text-brand">
            {title}
          </div>
        )}
        {photos.map((p, k) => (
          <img
            key={p.url}
            src={p.url}
            alt={`${title} — photo ${k + 1}`}
            loading={k === 0 ? 'eager' : 'lazy'}
            width={1200}
            height={800}
            className="block h-[17.5rem] w-full shrink-0 snap-start object-cover"
          />
        ))}
      </div>
      <Link href={backHref} aria-label={t('listing.back')} className={`${round} left-4 top-4`}>
        <Icon name="back" size={20} />
      </Link>
      <div className="absolute right-4 top-4 flex gap-2">
        <FavButton
          id={listingId}
          listingRef={listingRef}
          className="!h-[2.6rem] !w-[2.6rem] shadow-[0_2px_10px_rgba(26,18,21,0.2)]"
        />
        <ShareButton title={title} listingRef={listingRef} />
      </div>
      {photos.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Photo précédente"
            className={`${arrow} left-2.5`}
            onClick={() => go((i - 1 + photos.length) % photos.length)}
          >
            <Icon name="back" size={18} />
          </button>
          <button
            type="button"
            aria-label="Photo suivante"
            className={`${arrow} right-2.5`}
            onClick={() => go((i + 1) % photos.length)}
          >
            <Icon name="back" size={18} className="rotate-180" />
          </button>
          <span
            className="absolute bottom-10 right-4 rounded-full bg-[rgba(26,18,21,0.62)] px-2.5 py-0.5 text-xs font-semibold text-white"
            aria-live="polite"
          >
            {Math.min(i + 1, photos.length)} / {photos.length}
          </span>
        </>
      )}
    </div>
  );
}

export function ShareButton({ title, listingRef }: { title: string; listingRef: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={done ? t('actions.linkCopied') : t('actions.share')}
      className="grid h-[2.6rem] w-[2.6rem] place-items-center rounded-full bg-white shadow-[0_2px_10px_rgba(26,18,21,0.2)]"
      onClick={async () => {
        const url = `${location.origin}/fr/annonce/${listingRef}`;
        if (navigator.share) await navigator.share({ title, url }).catch(() => {});
        else {
          await navigator.clipboard?.writeText(url);
          setDone(true);
        }
      }}
    >
      <Icon name={done ? 'check' : 'share'} size={20} />
    </button>
  );
}
