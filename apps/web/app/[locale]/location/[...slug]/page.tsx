import { SearchResults } from '../../../../components/search-results';

export const dynamic = 'force-dynamic';

const TYPES: Record<string, string> = {
  appartement: 'apartment',
  studio: 'studio',
  maison: 'house',
  villa: 'villa',
  duplex: 'duplex',
  chambre: 'room',
};

/** URLs indexables : /location/cotonou/fidjrosse/appartement */
export default function SeoSearch({
  params,
  searchParams,
}: {
  params: { slug: string[] };
  searchParams: Record<string, string | undefined>;
}) {
  const [city, nb, type] = params.slug;
  const p: Record<string, string | undefined> = { ...searchParams, city };
  if (nb && !TYPES[nb]) p.neighborhoods = nb;
  const ty = TYPES[type ?? ''] ?? TYPES[nb ?? ''];
  if (ty) p.type = ty;
  return <SearchResults params={p} basePath={`/fr/location/${params.slug.join('/')}`} />;
}
