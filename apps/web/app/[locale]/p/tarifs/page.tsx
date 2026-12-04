import type { IconName } from '@plateforme/ui';
import { Notice } from '@plateforme/ui';
import { formatMoney } from '@plateforme/shared';
import { CtaLink, InfoCard, InfoPage } from '../../../../components/info-page';
import { serverApi } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

export const dynamic = 'force-dynamic';

const ICONS: Record<string, IconName> = { boost_listing: 'bolt', promote_profile: 'user' };

/** Tarifs : publication gratuite, services de visibilité payants, jamais de commission sur les loyers. */
export default async function PricingPage() {
  const products: any[] = (await serverApi('/products')) ?? [];
  return (
    <InfoPage
      title={t('pricing.title')}
      img="/banner.webp"
      icon="bolt"
      heroTitle={t('pricing.hero.title')}
      heroBody={t('pricing.intro')}
    >
      <InfoCard icon="plus" title={t('pricing.free.title')}>
        {t('pricing.free.body')}
      </InfoCard>
      <h2 className="mb-2 mt-5 text-lg font-extrabold">{t('pricing.boosts')}</h2>
      {products.map((p) => (
        <InfoCard key={p.code} icon={ICONS[p.type] ?? 'bolt'} title={p.name}>
          <p className="text-base font-extrabold text-brand">
            {formatMoney(p.price)}
            {p.durationDays ? ` · ${p.durationDays} j` : ''}
          </p>
          <p>{p.description}</p>
        </InfoCard>
      ))}
      <div className="mt-3">
        <Notice>{t('pricing.noCommission')}</Notice>
      </div>
      <div className="mt-6 flex flex-col gap-3">
        <CtaLink href="/fr/publier">{t('how.cta.publish')}</CtaLink>
      </div>
    </InfoPage>
  );
}
