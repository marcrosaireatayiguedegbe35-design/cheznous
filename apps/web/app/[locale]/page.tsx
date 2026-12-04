import Link from 'next/link';
import { Icon } from '@plateforme/ui';
import { ListingCard } from '../../components/cards';
import { HomeHeader } from '../../components/home-header';
import { WelcomeRedirect } from '../../components/welcome-redirect';
import { serverApi } from '../../lib/api';
import { t } from '../../lib/i18n';

export const dynamic = 'force-dynamic';

/** Catégories rapides : tuiles pastel (maquette n°2). */
/** Catégories rapides : photos (public/categories, crédits dans CREDITS.md). */
const QUICK = ['apartment', 'studio', 'house', 'short'] as const;

export default async function HomePage() {
  const [home, nbs] = await Promise.all([serverApi('/home'), serverApi('/geo/neighborhoods')]);
  const names: Record<string, string> = Object.fromEntries(
    (nbs ?? []).map((n: any) => [n.slug, n.name]),
  );
  const items = [...(home?.sponsored ?? []), ...(home?.recent ?? [])];
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 pb-6 pt-3">
      <WelcomeRedirect />
      <HomeHeader />

      <form action="/fr/recherche" role="search" className="flex items-center gap-2">
        <label className="flex min-h-[52px] flex-1 items-center gap-2 rounded-2xl bg-chip px-4">
          <Icon name="search" className="shrink-0 text-muted" />
          <input
            name="q"
            aria-label={t('search.keywords')}
            placeholder={t('home.searchPlaceholder2')}
            className="w-full bg-transparent text-base outline-none placeholder:text-muted"
          />
        </label>
        <Link
          href="/fr/filtres"
          aria-label={t('filters.title')}
          className="inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"
        >
          <Icon name="filter" />
        </Link>
      </form>

      <ul className="grid grid-cols-4 gap-3">
        {QUICK.map((type) => (
          <li key={type}>
            <Link
              href={
                type === 'short'
                  ? '/fr/recherche?category=short_stay'
                  : `/fr/recherche?type=${type}`
              }
              className="group relative block aspect-square overflow-hidden rounded-3xl bg-chip shadow-card"
            >
              <img
                src={`/categories/${type}.webp`}
                alt=""
                width={360}
                height={360}
                loading="eager"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              <span className="absolute inset-x-1.5 bottom-1.5 text-center text-[0.7rem] font-bold leading-tight text-white drop-shadow">
                {t(`cat.${type}`)}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <Link
        href="/fr/p/comment-ca-marche"
        className="relative flex min-h-[140px] items-end justify-between overflow-hidden rounded-3xl bg-night p-5 text-white"
      >
        <img
          src="/banner.webp"
          alt=""
          width={900}
          height={400}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <span className="absolute inset-0 bg-gradient-to-r from-night/85 via-night/45 to-transparent" />
        <span className="relative">
          <span className="block text-xl font-bold leading-tight">{t('home.banner.title')}</span>
          <span className="mt-1 block max-w-[14rem] text-sm text-white/85">
            {t('home.banner.body')}
          </span>
        </span>
        <span className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-night">
          <Icon name="chevron" />
        </span>
      </Link>

      <section aria-labelledby="featured" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 id="featured" className="text-xl font-bold">
            {t('home.featured')}
          </h2>
          <Link href="/fr/recherche" className="text-sm font-semibold text-brand">
            {t('home.viewAll')} →
          </Link>
        </div>
        {items.length === 0 ? (
          <p className="text-muted">{t('search.none')}</p>
        ) : (
          <ul className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4">
            {items.map((l: any) => (
              <ListingCard
                wide
                key={l.ref + (l.sponsored ? 's' : '')}
                l={l}
                nbName={names[l.neighborhoodSlug]}
              />
            ))}
          </ul>
        )}
      </section>

      {(home?.advertisers?.length ?? 0) > 0 && (
        <section aria-labelledby="adv" className="flex flex-col gap-3">
          <h2 id="adv" className="text-xl font-bold">
            {t('home.advertisers')}
          </h2>
          <div className="flex flex-wrap gap-2">
            {home.advertisers.map((a: any) => (
              <Link
                key={a.slug}
                href={`/fr/annonceur/${a.slug}`}
                className="inline-flex min-h-touch items-center gap-2 rounded-full bg-chip px-4 text-sm font-medium"
              >
                {a.displayName}{' '}
                <span className="rounded-full bg-accent px-2 text-xs font-semibold text-accent-fg">
                  {t('label.sponsored')}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <p className="rounded-2xl bg-warn-bg px-4 py-3 text-warn" role="note">
        {t('safety.neverPayBeforeVisit')}
      </p>
    </main>
  );
}
