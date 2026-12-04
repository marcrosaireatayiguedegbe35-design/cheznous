'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from '@plateforme/ui';
import { t } from '../lib/i18n';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

export function Header() {
  const { me, refresh } = useSession();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (me)
      api<{ unread: number }>('/notifications')
        .then((r) => setUnread(r.unread))
        .catch(() => {});
  }, [me]);
  const link =
    'inline-flex min-h-touch items-center rounded-2xl px-3 text-base font-medium hover:bg-brand-soft';
  return (
    <header className="sticky top-0 z-30 hidden border-b border-line bg-white/95 backdrop-blur md:block">
      <nav
        aria-label="Navigation principale"
        className="mx-auto flex max-w-5xl items-center gap-1 px-4 py-2"
      >
        <Link
          href="/fr"
          className="mr-auto inline-flex min-h-touch items-center gap-2 text-lg font-bold text-brand"
        >
          <Icon name="home" />
          {t('app.name')}
        </Link>
        <div className="hidden items-center gap-1 md:flex">
          <Link href="/fr/recherche" className={link}>
            {t('nav.search')}
          </Link>
          {me ? (
            <>
              <Link href="/fr/tableau-de-bord" className={link}>
                {t('nav.dashboard')}
              </Link>
              <Link href="/fr/favoris" className={link}>
                {t('tabs.saved')}
              </Link>
              <Link href="/fr/notifications" className={link}>
                {t('notifications.title')}
                {unread > 0 && (
                  <span className="ml-1 rounded-full bg-accent px-2 text-sm text-accent-fg">
                    {unread}
                  </span>
                )}
              </Link>
              <button
                className={link}
                onClick={async () => {
                  await api('/auth/logout', { method: 'POST', body: {} });
                  await refresh();
                  window.location.href = '/fr';
                }}
              >
                {t('nav.logout')}
              </button>
            </>
          ) : (
            <>
              <Link href="/fr/connexion" className={link}>
                {t('nav.login')}
              </Link>
              <Link href="/fr/inscription" className={link}>
                {t('nav.signup')}
              </Link>
            </>
          )}
        </div>
        <Link
          href="/fr/publier"
          className="inline-flex min-h-touch items-center gap-1 rounded-2xl bg-accent px-4 text-base font-semibold text-accent-fg"
        >
          <Icon name="plus" size={18} />
          {t('nav.publish')}
        </Link>
        {me && (
          <Link
            href="/fr/espace-chercheur"
            aria-label={t('seeker.notifications')}
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-full md:hidden"
          >
            <Icon name="bell" />
            {unread > 0 && (
              <span className="absolute right-1 top-1 h-3 w-3 rounded-full bg-red-600" />
            )}
          </Link>
        )}
      </nav>
    </header>
  );
}

/** Barre d'onglets mobile (comme sur la maquette) : Accueil, Recherche, Favoris, Profil. */
export function BottomNav() {
  const path = usePathname();
  if (['/annonce/', '/publier', '/filtres', '/bienvenue'].some((x) => path.includes(x)))
    return null;
  const tabs: [string, string, IconName, string[]][] = [
    ['/fr', t('tabs.home'), 'home', ['/fr']],
    ['/fr/recherche', t('tabs.search'), 'search', ['/fr/recherche', '/fr/location']],
    ['/fr/favoris', t('tabs.saved'), 'heart', ['/fr/favoris']],
    [
      '/fr/profil',
      t('tabs.profile'),
      'user',
      [
        '/fr/profil',
        '/fr/connexion',
        '/fr/inscription',
        '/fr/tableau-de-bord',
        '/fr/parametres',
        '/fr/demandes',
      ],
    ],
  ];
  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed bottom-0 left-1/2 w-full max-w-[430px] -translate-x-1/2 z-40 border-t border-line bg-white shadow-bar md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {tabs.map(([href, label, icon, match]) => {
          const active = match.some((m) => (m === '/fr' ? path === '/fr' : path.startsWith(m)));
          return (
            <li key={label}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs font-medium ${active ? 'text-brand' : 'text-muted'}`}
              >
                <Icon name={icon} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="mt-8 border-t border-line bg-white pb-24">
      <div className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted">
        {[
          ['comment-ca-marche', 'Comment ça marche'],
          ['faq', 'FAQ'],
          ['tarifs', 'Tarifs'],
          ['contact', 'Contact'],
          ['cgu', "Conditions d'utilisation"],
          ['confidentialite', 'Confidentialité'],
          ['mentions-legales', 'Mentions légales'],
        ].map(([s, l]) => (
          <Link key={s} href={`/fr/p/${s}`} className="hover:underline">
            {l}
          </Link>
        ))}
      </div>
    </footer>
  );
}
