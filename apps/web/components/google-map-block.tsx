'use client';
import { useState } from 'react';
import { Icon } from '@plateforme/ui';
import {
  directionsUrl,
  distanceKm,
  embedUrl,
  isMapsUrl,
  routeEmbedUrl,
  type LatLng,
} from '@plateforme/shared';
import { t } from '../lib/i18n';
import { ghostBtn, pillBtn } from './panel';

/**
 * Carte Google Maps affichée directement à partir du lien collé par l'annonceur.
 * « Depuis ma position » utilise la géolocalisation réelle du téléphone : elle reste dans le
 * navigateur et n'est transmise qu'à Google Maps pour tracer l'itinéraire.
 */
export function GoogleMapBlock({ place }: { place: LatLng & { mapsUrl: string } }) {
  const [me, setMe] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const open = isMapsUrl(place.mapsUrl) ? place.mapsUrl : null;

  const locate = () => {
    setErr(false);
    if (!('geolocation' in navigator)) return setErr(true);
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setMe({ lat: p.coords.latitude, lng: p.coords.longitude });
        setBusy(false);
      },
      () => {
        setErr(true);
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <iframe
        title={t('detail.location')}
        src={me ? routeEmbedUrl(me, place) : embedUrl(place)}
        className="h-64 w-full rounded-2xl border-0 bg-chip"
        loading="lazy"
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin"
      />
      {me && (
        <p className="text-sm font-semibold text-brand">
          {t('listing.distance', { km: distanceKm(me, place).toFixed(1).replace('.', ',') })}
        </p>
      )}
      {err && (
        <p role="alert" className="rounded-2xl bg-warn-bg px-4 py-3 text-sm text-warn">
          {t('listing.geoDenied')}
        </p>
      )}
      <div className="flex gap-2">
        {me ? (
          <button type="button" className={ghostBtn} onClick={() => setMe(null)}>
            {t('listing.stopRoute')}
          </button>
        ) : (
          <button type="button" className={ghostBtn} onClick={locate} disabled={busy}>
            <Icon name="pin" size={18} /> {busy ? '…' : t('listing.myPosition')}
          </button>
        )}
        <a
          className={pillBtn}
          href={directionsUrl(place, me ?? undefined)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('listing.directions')}
        </a>
      </div>
      {open && (
        <a
          className="text-center text-sm font-semibold text-brand underline"
          href={open}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('listing.openMaps')}
        </a>
      )}
    </div>
  );
}
