'use client';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from '@plateforme/ui';
import { t } from '../../../lib/i18n';

const FEATURES: [IconName, string, string][] = [
  ['home', 'welcome.f1', 'welcome.f1d'],
  ['plus', 'welcome.f2', 'welcome.f2d'],
  ['shield', 'welcome.f3', 'welcome.f3d'],
];

/** Écran d'accueil (maquette n°1) : fond sombre, logo, accroche, trois atouts, bouton doré. */
export default function Welcome() {
  const [cover, setCover] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/v1/home')
      .then((r) => r.json())
      .then((h) => setCover(h.recent?.[0]?.thumb ?? null))
      .catch(() => {});
  }, []);
  return (
    <main className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-night text-white">
      {cover && (
        <img
          src={cover}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-night/40 via-night/30 to-night" />
      <div className="relative flex flex-col items-center gap-3 px-6 pt-24 text-center">
        <Icon name="home" size={56} className="text-accent" />
        <h1 className="text-5xl font-semibold tracking-tight">{t('app.name')}</h1>
        <p className="text-lg text-white/85">{t('welcome.tagline')}</p>
      </div>
      <div className="relative flex flex-col gap-8 px-6 pb-10">
        <ul className="grid grid-cols-3 gap-2 text-center">
          {FEATURES.map(([icon, a, b]) => (
            <li key={a} className="flex flex-col items-center gap-1">
              <Icon name={icon} size={26} />
              <span className="font-semibold">{t(a)}</span>
              <span className="text-xs text-white/75">{t(b)}</span>
            </li>
          ))}
        </ul>
        <a
          href="/fr"
          onClick={() => {
            try {
              localStorage.setItem('plateforme.welcomed', '1');
            } catch {
              /* ignoré */
            }
          }}
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-accent text-lg font-semibold text-accent-fg"
        >
          {t('welcome.cta')} →
        </a>
      </div>
    </main>
  );
}
