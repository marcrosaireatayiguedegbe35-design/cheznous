import { CtaLink, InfoCard, InfoPage } from '../../../../components/info-page';
import { serverApi } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

export const dynamic = 'force-dynamic';

/** Contact : coordonnées renseignées dans le back-office (page « contact »), accès au support. */
export default async function ContactPage() {
  const page = await serverApi('/pages/contact');
  const body: string = page?.body ?? '';
  const missing = body.includes('[COORDONNÉES À FOURNIR]');
  return (
    <InfoPage
      title={t('contact.title')}
      img="/categories/studio.webp"
      icon="chat"
      heroTitle={t('contact.hero.title')}
      heroBody={t('contact.hero.body')}
    >
      <InfoCard icon="phone" title={t('contact.us')}>
        <p className="whitespace-pre-line">{missing ? t('contact.missing') : body}</p>
      </InfoCard>
      <InfoCard icon="help" title={t('contact.support.title')}>
        {t('contact.support.body')}
      </InfoCard>
      <InfoCard icon="shield" title={t('contact.report.title')}>
        {t('contact.report.body')}
      </InfoCard>
      <div className="mt-6 flex flex-col gap-3">
        <CtaLink href="/fr/aide">{t('faq.cta.support')}</CtaLink>
        <CtaLink href="/fr/p/faq" accent>
          {t('faq.title')}
        </CtaLink>
      </div>
    </InfoPage>
  );
}
