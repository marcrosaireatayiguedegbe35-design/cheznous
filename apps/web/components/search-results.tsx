import Link from 'next/link';
import { Icon } from '@plateforme/ui';
import { ListingCard } from './cards';
import { MapView } from './map-view';
import { SaveSearch } from './save-search';
import { serverApi } from '../lib/api';
import { t } from '../lib/i18n';

const FILTERS = [
  'category',
  'type',
  'city',
  'neighborhoods',
  'minPrice',
  'maxPrice',
  'bedrooms',
  'bathrooms',
  'minArea',
  'maxArea',
  'furnished',
  'minVerification',
  'excludeIntermediaries',
  'q',
  'sort',
  'near',
  'from',
  'to',
  'guests',
];
const TYPES: [string, string][] = [
  ['', 'Tous'],
  ['apartment', 'Appartement'],
  ['studio', 'Studio'],
  ['house', 'Maison'],
  ['villa', 'Villa'],
  ['duplex', 'Duplex'],
  ['room', 'Chambre'],
  ['@short', 'Courte durée'],
];

/** Liste ou carte des résultats (maquettes n°2 et n°4) ; les filtres détaillés sont sur la page « Filtres ». */
export async function SearchResults({
  params,
  basePath,
}: {
  params: Record<string, string | undefined>;
  basePath: string;
}) {
  const p = { ...params };
  if (p.areaRange) {
    const [a, b] = p.areaRange.split('-');
    if (a) p.minArea = a;
    if (b) p.maxArea = b;
  }
  const qs = new URLSearchParams();
  for (const k of FILTERS) if (p[k]) qs.set(k, p[k]!);
  const page = Number(p.page ?? 1);
  const view = p.vue === 'carte' ? 'carte' : 'liste';
  const [res, nbs, markers] = await Promise.all([
    serverApi(`/search/listings?${qs}&page=${page}`),
    serverApi('/geo/neighborhoods'),
    view === 'carte' ? serverApi(`/search/map?${qs}`) : Promise.resolve(null),
  ]);
  const names: Record<string, string> = Object.fromEntries(
    (nbs ?? []).map((n: any) => [n.slug, n.name]),
  );
  const link = (extra: Record<string, string>, drop: string[] = []) => {
    const x = new URLSearchParams(qs);
    for (const d of drop) x.delete(d);
    if (p.vue) x.set('vue', p.vue);
    for (const [k, v] of Object.entries(extra)) if (v) x.set(k, v);
    const s = x.toString();
    return `${basePath}${s ? `?${s}` : ''}`;
  };
  const activeFilters = [
    'bedrooms',
    'bathrooms',
    'minPrice',
    'maxPrice',
    'minArea',
    'furnished',
    'minVerification',
    'excludeIntermediaries',
    'from',
    'guests',
  ].filter((k) => qs.has(k)).length;
  return (
    <main
      className={`mx-auto flex max-w-5xl flex-col gap-3 px-4 pt-3 ${view === 'carte' ? 'pb-0' : 'pb-6'}`}
    >
      <h1 className="sr-only">{t('search.title')}</h1>
      <form method="get" action={basePath} role="search" className="flex items-center gap-2">
        <label className="flex min-h-[52px] flex-1 items-center gap-2 rounded-2xl bg-chip px-4">
          <Icon name="search" className="shrink-0 text-muted" />
          <input
            name="q"
            defaultValue={p.q}
            aria-label={t('search.keywords')}
            placeholder={t('home.searchPlaceholder2')}
            className="w-full bg-transparent text-base outline-none placeholder:text-muted"
          />
        </label>
        {p.type && <input type="hidden" name="type" value={p.type} />}
        {p.vue && <input type="hidden" name="vue" value={p.vue} />}
        <Link
          href={`/fr/filtres?${qs}`}
          aria-label={t('filters.title')}
          className="relative inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"
        >
          <Icon name="filter" />
          {activeFilters > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-accent-fg">
              {activeFilters}
            </span>
          )}
        </Link>
      </form>

      <nav
        aria-label={t('filters.propertyType')}
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
      >
        {TYPES.map(([v, l]) => {
          const on =
            v === '@short'
              ? p.category === 'short_stay'
              : (p.type ?? '') === v && p.category !== 'short_stay';
          return (
            <Link
              key={v}
              href={
                v === '@short'
                  ? link({ category: 'short_stay', page: '' }, ['type'])
                  : link({ type: v, page: '' }, v ? ['category'] : ['type', 'category'])
              }
              aria-current={on ? 'true' : undefined}
              className={`inline-flex min-h-touch shrink-0 items-center gap-1 rounded-full px-5 text-sm font-semibold ${on ? 'bg-brand text-brand-fg' : 'bg-white text-ink shadow-card'}`}
            >
              {on && <Icon name="check" size={16} />}
              {l}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted">
          {res ? t('search.count', { n: res.total }) : t('err.generic')}
        </p>
        <SaveSearch criteria={Object.fromEntries(qs)} />
        <div className="inline-flex rounded-2xl bg-chip p-1" role="group" aria-label="Affichage">
          <Link
            href={link({ vue: 'liste' })}
            aria-current={view === 'liste'}
            className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-sm font-semibold ${view === 'liste' ? 'bg-brand text-brand-fg' : ''}`}
          >
            <Icon name="list" size={16} /> {t('search.listView')}
          </Link>
          <Link
            href={link({ vue: 'carte' })}
            aria-current={view === 'carte'}
            className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-sm font-semibold ${view === 'carte' ? 'bg-brand text-brand-fg' : ''}`}
          >
            <Icon name="map" size={16} /> {t('search.mapView')}
          </Link>
        </div>
      </div>

      {view === 'carte' && markers && (
        <div className="-mx-4">
          <MapView markers={markers} height={540} flush />
        </div>
      )}
      {res && res.items.length === 0 && (
        <p className="rounded-2xl bg-chip p-6 text-center text-muted">{t('search.none')}</p>
      )}
      {view === 'liste' && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(res?.items ?? []).map((l: any) => (
            <ListingCard
              key={l.ref + (l.sponsored ? 's' : '')}
              l={l}
              nbName={names[l.neighborhoodSlug]}
            />
          ))}
        </ul>
      )}
      {view === 'liste' && res && res.total > res.page * res.limit && (
        <Link
          className="inline-flex min-h-touch items-center self-center rounded-2xl bg-chip px-6 font-semibold"
          href={link({ page: String(page + 1) })}
        >
          {t('search.more')}
        </Link>
      )}
    </main>
  );
}
