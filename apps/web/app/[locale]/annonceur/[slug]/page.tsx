import { notFound } from 'next/navigation';
import { Badge } from '@plateforme/ui';
import { formatDate } from '@plateforme/shared';
import { ListingCard } from '../../../../components/cards';
import { serverApi } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

export const dynamic = 'force-dynamic';

export default async function ProfilePage({ params }: { params: { slug: string } }) {
  const p = await serverApi(`/profiles/${params.slug}`);
  if (!p) notFound();
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{p.displayName}</h1>
      <div className="flex flex-wrap gap-2">
        <Badge>{t(`kind.${p.kind}`)}</Badge>
        {p.phoneVerified && <Badge>{t('badge.phoneVerified')}</Badge>}
        {p.identityVerifiedAt && (
          <Badge>
            {t('badge.identityVerified', { date: formatDate(new Date(p.identityVerifiedAt)) })}
          </Badge>
        )}
        <Badge>{t('profile.since', { date: formatDate(new Date(p.since)) })}</Badge>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {p.listings.map((l: any) => (
          <ListingCard key={l.ref} l={l} />
        ))}
      </ul>
    </main>
  );
}
