import { SearchResults } from '../../../components/search-results';

export const dynamic = 'force-dynamic';

export default function SearchPage({
  searchParams,
}: {
  searchParams: Record<string, string | undefined>;
}) {
  return <SearchResults params={searchParams} basePath="/fr/recherche" />;
}
