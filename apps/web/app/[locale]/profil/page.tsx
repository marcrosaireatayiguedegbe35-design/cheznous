'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from '@plateforme/ui';
import { api } from '../../../lib/api';
import { t } from '../../../lib/i18n';
import { useSession } from '../../../lib/session';

/** Écran « Profil » (maquette n°8). */
export default function ProfilePage() {
  const { me, refresh } = useSession();
  const [n, setN] = useState({ saved: 0, inquiries: 0, visits: 0, unread: 0 });
  useEffect(() => {
    if (!me) return;
    Promise.all([
      api('/favorites'),
      api('/me/contacts'),
      api('/me/visit-requests'),
      api('/notifications'),
    ])
      .then(([f, c, v, no]) =>
        setN({ saved: f.length, inquiries: c.length, visits: v.sent.length, unread: no.unread }),
      )
      .catch(() => {});
  }, [me]);
  if (me === undefined) return <main className="px-4 py-8">…</main>;
  if (me === null) {
    return (
      <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-16 text-center">
        <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-chip text-brand">
          <Icon name="user" size={36} />
        </span>
        <h1 className="text-2xl font-bold">{t('profile.loginTitle')}</h1>
        <p className="text-muted">{t('profile.loginBody')}</p>
        <Link
          href="/fr/connexion"
          className="inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-brand text-lg font-semibold text-brand-fg"
        >
          {t('nav.login')}
        </Link>
        <Link
          href="/fr/inscription"
          className="inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-chip text-lg font-semibold"
        >
          {t('nav.signup')}
        </Link>
      </main>
    );
  }
  // Menu façon LoveLink : icône, libellé, pastille éventuelle, chevron
  const rows: [IconName, string, string, string, number?][] = [
    ['plus', t('nav.publish'), t('publish.title'), '/fr/publier'],
    ['home', t('profile.myListings'), t('profile.myListingsD'), '/fr/tableau-de-bord'],
    ['inquiry', t('profile.myInquiries'), t('profile.myInquiriesD'), '/fr/demandes'],
    [
      'bell',
      t('profile.notifications'),
      t('profile.notificationsD'),
      '/fr/notifications',
      n.unread,
    ],
    ['settings', t('profile.settings'), t('profile.settingsD'), '/fr/parametres'],
    ['shield', t('profile.privacy'), t('profile.privacyD'), '/fr/securite'],
    ['help', t('help.title'), t('profile.helpD'), '/fr/aide'],
    ['trash', t('profile.deleteAccount'), '', '/fr/securite#supprimer'],
  ];
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 pb-6 pt-3">
      <div className="flex items-center justify-between pt-1">
        <h1 className="text-xl font-bold">{t('profile.title')}</h1>
        <Link
          href="/fr/parametres"
          aria-label={t('profile.settings')}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full"
        >
          <Icon name="settings" fill />
        </Link>
      </div>
      <div className="flex items-center gap-4">
        <span className="inline-flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-brand-soft text-3xl font-bold text-brand">
          {me.name.slice(0, 1)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xl font-bold">{me.name}</p>
          <p className="truncate text-muted">{me.phone}</p>
          {me.phoneVerified && (
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand">
              <Icon name="check" size={14} /> {t('profile.verified')}
            </span>
          )}
        </div>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-line rounded-2xl bg-white py-4 text-center shadow-card">
        {(
          [
            ['profile.stat.saved', n.saved],
            ['profile.stat.inquiries', n.inquiries],
            ['profile.stat.visits', n.visits],
          ] as [string, number][]
        ).map(([k, v]) => (
          <div key={k}>
            <dd className="text-2xl font-bold">{v}</dd>
            <dt className="text-sm text-muted">{t(k)}</dt>
          </div>
        ))}
      </dl>
      <ul className="divide-y divide-brand/10 rounded-3xl bg-white shadow-card">
        {rows.map(([icon, title, sub, href, badge]) => (
          <li key={href + title}>
            <Link href={href} className="flex min-h-[64px] items-center gap-4 px-5 py-3">
              <Icon
                name={icon}
                size={26}
                fill={icon === 'settings'}
                className="shrink-0 text-brand"
              />
              <span className="mr-auto">
                <span className="block text-base font-bold">{title}</span>
                {sub && <span className="block text-sm text-muted">{sub}</span>}
              </span>
              {!!badge && (
                <span className="rounded-full bg-accent px-2 text-sm font-bold text-accent-fg">
                  {badge}
                </span>
              )}
              <Icon name="chevron" size={18} className="text-brand/60" />
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            className="flex min-h-[64px] w-full items-center gap-4 px-5 py-3 text-left"
            onClick={async () => {
              await api('/auth/logout', { method: 'POST', body: {} });
              await refresh();
              location.href = '/fr';
            }}
          >
            <Icon name="logout" size={26} className="shrink-0 text-brand" />
            <span className="mr-auto text-base font-bold">{t('profile.logout')}</span>
            <Icon name="chevron" size={18} className="text-brand/60" />
          </button>
        </li>
      </ul>
    </main>
  );
}
