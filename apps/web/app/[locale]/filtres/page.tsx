import Link from 'next/link';
import { PriceRange } from '../../../components/price-range';
import { t } from '../../../lib/i18n';

export const dynamic = 'force-dynamic';

const TYPES: [string, string][] = [
  ['apartment', 'Appartement'],
  ['studio', 'Studio'],
  ['house', 'Maison'],
  ['villa', 'Villa'],
  ['duplex', 'Duplex'],
  ['room', 'Chambre'],
];
const AREAS: [string, string, string][] = [
  ['', '', 'Peu importe'],
  ['1', '30', 'Moins de 30 m²'],
  ['30', '60', '30 à 60 m²'],
  ['60', '100', '60 à 100 m²'],
  ['100', '', 'Plus de 100 m²'],
];

/** Pastille radio stylée (fonctionne sans JavaScript). Sélectionné : vert plein, comme la maquette. */
function Chip({
  name,
  value,
  checked,
  children,
  square,
}: {
  name: string;
  value: string;
  checked: boolean;
  children: React.ReactNode;
  square?: boolean;
}) {
  return (
    <label className="cursor-pointer">
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={checked}
        className="peer sr-only"
      />
      <span
        className={`inline-flex min-h-[48px] items-center justify-center bg-chip px-5 text-base font-medium peer-checked:bg-brand peer-checked:text-brand-fg peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${square ? 'min-w-[56px] rounded-xl' : 'rounded-2xl'}`}
      >
        {children}
      </span>
    </label>
  );
}

/** Écran « Filtres » (maquette n°5). Le formulaire envoie vers la recherche. */
export default function FiltersPage({
  searchParams,
}: {
  searchParams: Record<string, string | undefined>;
}) {
  const p = searchParams;
  const area = AREAS.findIndex(([a, b]) => a === (p.minArea ?? '') && b === (p.maxArea ?? ''));
  return (
    <main className="mx-auto flex max-w-xl flex-col px-4 pb-28 pt-3">
      <header className="flex items-center justify-between pb-4 pt-1">
        <Link
          href="/fr/recherche"
          aria-label="Fermer"
          className="inline-flex h-11 w-11 items-center justify-center text-2xl"
        >
          ✕
        </Link>
        <h1 className="text-xl font-bold">{t('filters.title')}</h1>
        <Link href="/fr/filtres" className="min-w-[88px] text-right font-semibold text-brand">
          {t('filters.reset')}
        </Link>
      </header>
      <form method="get" action="/fr/recherche" className="flex flex-col gap-7">
        <input type="hidden" name="q" value={p.q ?? ''} />
        <input type="hidden" name="city" value={p.city ?? ''} />
        <input type="hidden" name="category" value={p.category ?? ''} />
        <input type="hidden" name="neighborhoods" value={p.neighborhoods ?? ''} />
        <fieldset>
          <legend className="mb-3 text-lg font-bold">{t('filters.propertyType')}</legend>
          <div className="flex flex-wrap gap-2">
            {TYPES.map(([v, l]) => (
              <Chip key={v} name="type" value={v} checked={p.type === v}>
                {l}
              </Chip>
            ))}
          </div>
        </fieldset>
        <section aria-labelledby="price">
          <h2 id="price" className="mb-3 text-lg font-bold">
            {t('filters.price')}
          </h2>
          <PriceRange min={Number(p.minPrice) || 0} max={Number(p.maxPrice) || 1_000_000} />
        </section>
        <fieldset>
          <legend className="mb-3 text-lg font-bold">{t('filters.bedrooms')}</legend>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <Chip
                square
                key={n}
                name="bedrooms"
                value={String(n)}
                checked={p.bedrooms === String(n)}
              >
                {n}+
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-3 text-lg font-bold">{t('filters.bathrooms')}</legend>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4].map((n) => (
              <Chip
                square
                key={n}
                name="bathrooms"
                value={String(n)}
                checked={p.bathrooms === String(n)}
              >
                {n}+
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-3 text-lg font-bold">{t('filters.area')}</legend>
          <div className="flex flex-wrap gap-2">
            {AREAS.map(([a, b, l], i) => (
              <label key={l} className="cursor-pointer">
                <input
                  type="radio"
                  name="areaRange"
                  value={`${a}-${b}`}
                  defaultChecked={i === Math.max(area, 0)}
                  className="peer sr-only"
                />
                <span className="inline-flex min-h-[48px] items-center rounded-2xl bg-chip px-5 font-medium peer-checked:bg-brand peer-checked:text-brand-fg">
                  {l}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-lg font-bold">{t('filters.stay')}</legend>
          <p className="mb-3 text-sm text-muted">{t('filters.stayNote')}</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm text-muted">
              {t('filters.arrival')}
              <input
                type="date"
                name="from"
                defaultValue={p.from}
                className="min-h-[48px] rounded-2xl bg-chip px-3 text-base text-ink"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-muted">
              {t('filters.departure')}
              <input
                type="date"
                name="to"
                defaultValue={p.to}
                className="min-h-[48px] rounded-2xl bg-chip px-3 text-base text-ink"
              />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-1 font-medium">{t('filters.guests')}</span>
            <Chip square name="guests" value="" checked={!p.guests}>
              {t('search.all')}
            </Chip>
            {[2, 4, 6, 8].map((n) => (
              <Chip square key={n} name="guests" value={String(n)} checked={p.guests === String(n)}>
                {n}+
              </Chip>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-1">
          <label className="flex min-h-touch items-center gap-3">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[rgb(12,74,58)]"
              name="furnished"
              value="true"
              defaultChecked={p.furnished === 'true'}
            />{' '}
            {t('search.furnishedYes')}
          </label>
          <label className="flex min-h-touch items-center gap-3">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[rgb(12,74,58)]"
              name="minVerification"
              value="2"
              defaultChecked={p.minVerification === '2'}
            />{' '}
            {t('search.verifiedOnly')}
          </label>
          <label className="flex min-h-touch items-center gap-3">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[rgb(12,74,58)]"
              name="excludeIntermediaries"
              value="true"
              defaultChecked={p.excludeIntermediaries === 'true'}
            />{' '}
            {t('search.noIntermediaries')}
          </label>
        </div>
        <div className="fixed bottom-0 left-1/2 w-full max-w-[430px] -translate-x-1/2 bg-white p-4 shadow-bar">
          <button className="mx-auto block min-h-[56px] w-full max-w-xl rounded-2xl bg-brand text-lg font-semibold text-brand-fg">
            {t('filters.apply')}
          </button>
        </div>
      </form>
    </main>
  );
}
