'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon } from '@plateforme/ui';
import { BENIN_CITIES, nearestCity } from '@plateforme/shared';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { useSession } from '../lib/session';

/** En-tête de l'accueil (maquette n°2) : ville, cloche, salutation. */
const optCls =
  'flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[0.95rem] font-medium hover:bg-chip';

/** Les villes proposées sont toutes celles du Bénin, pas seulement celles qui ont déjà des annonces. */
export function HomeHeader() {
  const { me } = useSession();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (me)
      api<{ unread: number }>('/notifications')
        .then((r) => setUnread(r.unread))
        .catch(() => {});
  }, [me]);
  const [open, setOpen] = useState(false);
  const [city, setCity] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [geoErr, setGeoErr] = useState(false);
  useEffect(() => {
    try {
      setCity(localStorage.getItem('city'));
    } catch {
      /* stockage indisponible : la ville n'est simplement pas mémorisée */
    }
  }, []);
  const current = BENIN_CITIES.find((c) => c.slug === city);
  const pick = (slug: string | null) => {
    try {
      if (slug) localStorage.setItem('city', slug);
      else localStorage.removeItem('city');
    } catch {
      /* ignoré */
    }
    window.location.href = slug ? `/fr/recherche?city=${slug}` : '/fr/recherche';
  };
  /** Position réelle du téléphone → ville la plus proche. */
  const locate = () => {
    setGeoErr(false);
    if (!('geolocation' in navigator)) return setGeoErr(true);
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => pick(nearestCity({ lat: p.coords.latitude, lng: p.coords.longitude }).slug),
      () => {
        setBusy(false);
        setGeoErr(true);
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 },
    );
  };
  const first = me?.name?.split(' ')[0];
  return (
    <header className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <div className="relative">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label={t('search.city')}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex min-h-touch items-center gap-1 text-base font-semibold"
          >
            <Icon name="pin" className="text-brand" />
            {current?.name ?? t('home.allCities')}
            <Icon name="down" size={16} />
          </button>
          {open && (
            <ul
              role="listbox"
              className="absolute left-0 top-full z-30 mt-1 max-h-80 w-64 overflow-y-auto rounded-2xl bg-white p-1.5 shadow-bar"
            >
              <li>
                <button
                  type="button"
                  className={`${optCls} !justify-start`}
                  onClick={locate}
                  disabled={busy}
                >
                  <Icon name="pin" size={18} className="text-brand" />
                  {busy ? '…' : t('home.nearMe')}
                </button>
              </li>
              {geoErr && <li className="px-3 pb-1 text-xs text-warn">{t('listing.geoDenied')}</li>}
              <li>
                <button type="button" className={optCls} onClick={() => pick(null)}>
                  {t('home.allCities')}
                </button>
              </li>
              {BENIN_CITIES.map((c) => (
                <li key={c.slug}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={c.slug === city}
                    className={`${optCls} ${c.slug === city ? 'bg-brand-soft font-bold' : ''}`}
                    onClick={() => pick(c.slug)}
                  >
                    {c.name}
                    {c.slug === city && <Icon name="check" size={16} className="text-brand" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Link
          href="/fr/publier"
          className="ml-auto mr-2 inline-flex min-h-touch items-center gap-1 rounded-2xl bg-accent px-4 text-sm font-semibold text-accent-fg md:hidden"
        >
          <Icon name="plus" size={16} />
          {t('nav.publish')}
        </Link>
        <Link
          href="/fr/notifications"
          aria-label={t('notifications.title')}
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-card"
        >
          <Icon name="bell" />
          {unread > 0 && (
            <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-red-500" />
          )}
        </Link>
      </div>
      <h1 className="mt-2 text-3xl font-bold">
        {first ? t('home.hello2', { name: first }) : t('home.welcome')}
      </h1>
      <p className="text-muted">{t('home.subtitle')}</p>
    </header>
  );
}
