'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@plateforme/ui';
import { AuthGate } from '../../../components/auth-gate';
import { ListingCard } from '../../../components/cards';
import { PageHeader } from '../../../components/page-header';
import { api } from '../../../lib/api';
import { t } from '../../../lib/i18n';

/** Écran « Favoris » (maquette n°6) : onglets, lignes d'annonces, cœur rouge. */
function Saved() {
  const [tab, setTab] = useState<'listings' | 'alerts'>('listings');
  const [favs, setFavs] = useState<any[]>([]);
  const [saved, setSaved] = useState<any[]>([]);
  const load = useCallback(async () => {
    const [f, s] = await Promise.all([api('/favorites'), api('/saved-searches')]);
    setFavs(f);
    setSaved(s);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <main className="mx-auto flex max-w-2xl flex-col px-4 pb-6 pt-3">
      <PageHeader
        title={t('saved.title')}
        back={false}
        right={
          tab === 'listings' && favs.length > 0 ? (
            <button
              type="button"
              aria-label={t('saved.clear')}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full"
              onClick={async () => {
                if (!confirm(t('saved.clear') + ' ?')) return;
                for (const f of favs) await api(`/favorites/${f.id}`, { method: 'DELETE' });
                await load();
              }}
            >
              <Icon name="trash" />
            </button>
          ) : undefined
        }
      />
      <div role="tablist" className="mb-4 grid grid-cols-2 rounded-2xl bg-chip p-1">
        {(['listings', 'alerts'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`min-h-[44px] rounded-xl text-base font-semibold ${tab === k ? 'bg-brand text-brand-fg' : 'text-ink'}`}
          >
            {k === 'listings' ? t('saved.tabListings') : t('saved.tabAlerts')}
          </button>
        ))}
      </div>
      {tab === 'listings' ? (
        favs.length === 0 ? (
          <p className="py-10 text-center text-muted">{t('saved.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {favs.map((l) => (
              <ListingCard row key={l.id} l={l} />
            ))}
          </ul>
        )
      ) : saved.length === 0 ? (
        <p className="py-10 text-center text-muted">{t('saved.emptyAlerts')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {saved.map((s) => (
            <li
              key={s._id}
              className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card"
            >
              <Link
                className="mr-auto font-semibold"
                href={`/fr/recherche?${new URLSearchParams(s.criteria)}`}
              >
                {Object.values(s.criteria).join(' · ') || t('search.title')}
                <span className="block text-sm font-normal text-muted">
                  {t(`freq.${s.frequency}`)}
                </span>
              </Link>
              <button
                type="button"
                aria-label={t('seeker.delete')}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full"
                onClick={async () => {
                  await api(`/saved-searches/${s._id}`, { method: 'DELETE' });
                  await load();
                }}
              >
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
export default function Page() {
  return (
    <AuthGate>
      <Saved />
    </AuthGate>
  );
}
