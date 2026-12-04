import { notFound } from 'next/navigation';
import { formatMoney } from '@plateforme/shared';
import { serverApi } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

export const dynamic = 'force-dynamic';

export default async function StaticPage({ params }: { params: { slug: string } }) {
  if (params.slug === 'tarifs') {
    const products = (await serverApi('/products')) ?? [];
    return (
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">{t('pricing.title')}</h1>
        <p>{t('pricing.intro')}</p>
        <ul className="flex flex-col gap-3">
          {products.map((p: any) => (
            <li key={p.code} className="rounded-2xl bg-white shadow-card p-4">
              <p className="text-lg font-semibold">
                {p.name} — {formatMoney(p.price)}
              </p>
              <p className="text-muted">{p.description}</p>
            </li>
          ))}
        </ul>
      </main>
    );
  }
  const page = await serverApi(`/pages/${params.slug}`);
  if (!page) notFound();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{page.title}</h1>
      <p className="whitespace-pre-line">{page.body}</p>
    </main>
  );
}
