import Link from 'next/link';
import { Icon, Notice, type IconName } from '@plateforme/ui';
import { HowTabs } from '../../../../components/how-tabs';
import { PageHeader } from '../../../../components/page-header';
import { t } from '../../../../lib/i18n';

/** Page « Comment ça marche » : bandeau, trois parcours, engagements, appels à l'action. */
export default function HowItWorks() {
  return (
    <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
      <PageHeader title={t('how.title')} backHref="/fr" />

      <section className="relative mb-6 flex min-h-[260px] items-end overflow-hidden rounded-3xl bg-night p-6 text-white">
        <img
          src="/how-hero.webp"
          alt=""
          width={900}
          height={620}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-night/95 via-night/55 to-night/10" />
        <div className="relative">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <Icon name="home" size={26} className="text-accent" />
          </span>
          <h2 className="mt-4 text-2xl font-extrabold leading-tight">{t('how.hero.title')}</h2>
          <p className="mt-2 text-sm text-white/85">{t('how.hero.body')}</p>
        </div>
      </section>

      <HowTabs />

      <section aria-labelledby="trust" className="mt-8">
        <h2 id="trust" className="mb-3 text-xl font-extrabold">
          {t('how.trust.title')}
        </h2>
        <ul className="grid grid-cols-2 gap-3">
          {[
            ['bell', '1'],
            ['shield', '2'],
            ['lock', '3'],
            ['check', '4'],
          ].map(([icon, n]) => (
            <li key={n} className="rounded-2xl bg-white p-4 shadow-card">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <Icon name={icon as IconName} size={20} />
              </span>
              <h3 className="mt-2 text-sm font-extrabold">{t(`how.trust.${n}.t`)}</h3>
              <p className="mt-1 text-xs text-muted">{t(`how.trust.${n}.b`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-6">
        <Notice>{t('safety.neverPayBeforeVisit')}</Notice>
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <Link
          href="/fr/recherche"
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-gradient-to-br from-brand to-[#14664f] px-6 font-bold text-white shadow-card"
        >
          <Icon name="search" size={20} /> {t('how.cta.search')}
        </Link>
        <Link
          href="/fr/publier"
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-accent px-6 font-bold text-accent-fg"
        >
          <Icon name="plus" size={20} /> {t('how.cta.publish')}
        </Link>
        <Link href="/fr/p/faq" className="text-center font-semibold text-brand underline">
          {t('how.faq')}
        </Link>
      </div>
    </main>
  );
}
