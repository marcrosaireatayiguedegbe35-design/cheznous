import { notFound } from 'next/navigation';
import { Notice } from '@plateforme/ui';
import { InfoPage, LegalBody } from '../../../../components/info-page';
import { serverApi } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

export const dynamic = 'force-dynamic';

/** Texte juridique (« mentions-legales ») : contenu géré dans le back-office, présenté sur le modèle des pages d'information. */
export default async function LegalPage() {
  const page = await serverApi('/pages/mentions-legales');
  if (!page) notFound();
  const body = String(page.body ?? '');
  const pending = /\[(À COMPLÉTER|TEXTE À FOURNIR)/.test(body);
  return (
    <InfoPage
      title={page.title}
      img="/categories/short.webp"
      icon="building"
      heroTitle={page.title}
      heroBody={t('legal.hero.body')}
    >
      {pending && (
        <div className="mb-3">
          <Notice>{t('legal.pending')}</Notice>
        </div>
      )}
      <LegalBody text={body} />
      <p className="mt-4 text-center text-xs text-muted">
        {t('legal.updated', {
          date: new Date(page.updatedAt ?? Date.now()).toLocaleDateString('fr-FR'),
        })}
      </p>
    </InfoPage>
  );
}
