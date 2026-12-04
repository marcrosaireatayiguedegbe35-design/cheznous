import { notFound } from 'next/navigation';
import { formatMoney } from '@plateforme/shared';
import { ListingCard } from '../../../../components/cards';
import { serverApi } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

export const dynamic = 'force-dynamic';

export default async function NeighborhoodPage({ params }: { params: { slug: string } }) {
  const d = await serverApi(`/neighborhoods/${params.slug}`);
  if (!d) notFound();
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">
        {t('nb.title', { name: d.neighborhood.name, city: d.neighborhood.city })}
      </h1>
      <p className="text-muted">{d.neighborhood.description}</p>
      <p>
        {t('nb.stats', {
          n: d.stats.count,
          median: d.stats.medianPrice ? formatMoney(d.stats.medianPrice) : '—',
        })}
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {d.listings.map((l: any) => (
          <ListingCard key={l.ref} l={l} nbName={d.neighborhood.name} />
        ))}
      </ul>
    </main>
  );
}
