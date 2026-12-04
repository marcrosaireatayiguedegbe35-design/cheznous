import { Icon, Notice } from '@plateforme/ui';
import { CtaLink, InfoPage } from '../../../../components/info-page';
import { t } from '../../../../lib/i18n';

const GROUPS = [
  { title: 'faq.g1', ids: [1, 2, 3] },
  { title: 'faq.g2', ids: [4, 7, 8] },
  { title: 'faq.g3', ids: [5, 9, 10, 6] },
];

/** FAQ : questions regroupées, dépliables. */
export default function FaqPage() {
  return (
    <InfoPage
      title={t('faq.title')}
      img="/categories/apartment.webp"
      icon="help"
      heroTitle={t('faq.hero.title')}
      heroBody={t('faq.hero.body')}
    >
      {GROUPS.map((g) => (
        <section key={g.title} className="mb-4">
          <h2 className="mb-2 text-lg font-extrabold">{t(g.title)}</h2>
          <div className="rounded-2xl bg-white px-4 shadow-card">
            {g.ids.map((n) => (
              <details key={n} className="group border-b border-brand/10 last:border-b-0">
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden">
                  {t(`help.q${n}`)}
                  <Icon
                    name="plus"
                    size={18}
                    className="shrink-0 text-brand transition-transform group-open:rotate-45"
                  />
                </summary>
                <p className="pb-4 text-sm text-muted">{t(`help.a${n}`)}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <Notice>{t('safety.neverPayBeforeVisit')}</Notice>
      <div className="mt-6 flex flex-col gap-3">
        <CtaLink href="/fr/aide">{t('faq.cta.support')}</CtaLink>
        <CtaLink href="/fr/p/comment-ca-marche" accent>
          {t('how.title')}
        </CtaLink>
      </div>
    </InfoPage>
  );
}
