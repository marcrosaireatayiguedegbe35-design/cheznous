'use client';
import { useState } from 'react';
import { Icon, type IconName } from '@plateforme/ui';
import { t } from '../lib/i18n';

const FLOWS: Record<string, { icon: IconName; n: number }> = {
  seek: { icon: 'search', n: 4 },
  pub: { icon: 'plus', n: 5 },
  stay: { icon: 'sofa', n: 4 },
};
const ICONS: Record<string, IconName[]> = {
  seek: ['filter', 'shield', 'chat', 'pin'],
  pub: ['user', 'home', 'check', 'bell', 'share'],
  stay: ['sofa', 'pin', 'chat', 'lock'],
};
const TABS: [string, string][] = [
  ['seek', 'how.tab.seek'],
  ['pub', 'how.tab.publish'],
  ['stay', 'how.tab.stay'],
];

/** Trois parcours : chercher, publier, courte durée. Étapes numérotées reliées par un filet. */
export function HowTabs() {
  const [tab, setTab] = useState('seek');
  const flow = FLOWS[tab]!;
  return (
    <section aria-label={t('how.title')}>
      <div role="tablist" className="mb-5 grid grid-cols-3 rounded-2xl bg-chip p-1">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`min-h-[44px] rounded-xl px-2 text-sm font-bold ${tab === k ? 'bg-brand text-brand-fg' : 'text-ink'}`}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <ol className="relative flex flex-col gap-4">
        {Array.from({ length: flow.n }, (_, i) => i + 1).map((i) => (
          <li key={`${tab}${i}`} className="relative flex gap-4">
            <div className="flex flex-col items-center">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-[#14664f] text-white shadow-card">
                <Icon name={ICONS[tab]![i - 1] ?? flow.icon} size={22} />
              </span>
              {i < flow.n && <span className="mt-1 w-0.5 flex-1 bg-brand/20" />}
            </div>
            <div className="mb-1 flex-1 rounded-2xl bg-white p-4 shadow-card">
              <p className="text-xs font-bold uppercase tracking-wide text-accent-fg/70">
                <span className="mr-1 rounded-full bg-accent px-2 py-0.5 text-accent-fg">{i}</span>
              </p>
              <h3 className="mt-1 text-base font-extrabold">{t(`how.${tab}.${i}.t`)}</h3>
              <p className="mt-1 text-sm text-muted">{t(`how.${tab}.${i}.b`)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
