'use client';
import { useState } from 'react';
import { Icon } from '@plateforme/ui';
import { AuthGate } from '../../../components/auth-gate';
import { ErrorBox, Field, TextArea, TextInput } from '../../../components/form';
import { PageHeader } from '../../../components/page-header';
import { Panel, pillBtn } from '../../../components/panel';
import { api, errMsg } from '../../../lib/api';
import { t } from '../../../lib/i18n';

/** Aide & Support (modèle LoveLink) : questions fréquentes dépliables, puis formulaire de contact. */
function Help() {
  const [f, setF] = useState({ subject: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
      <PageHeader title={t('help.title')} backHref="/fr/profil" />
      <Panel title={t('help.faq')}>
        {[1, 2, 3, 4, 5, 6].map((n) => (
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
      </Panel>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          setBusy(true);
          try {
            await api('/me/support', { body: f });
            setSent(true);
            setF({ subject: '', message: '' });
          } catch (x) {
            setErr(errMsg(x));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Panel title={t('help.contact')}>
          {sent && (
            <p
              role="status"
              className="mb-3 rounded-2xl bg-brand-soft px-4 py-3 font-semibold text-brand"
            >
              {t('help.sent')}
            </p>
          )}
          <ErrorBox message={err} />
          <div className="flex flex-col gap-3">
            <Field label={t('help.subject')}>
              <TextInput
                required
                minLength={3}
                maxLength={80}
                value={f.subject}
                placeholder={t('help.subjectPh')}
                onChange={(e) => setF({ ...f, subject: e.target.value })}
              />
            </Field>
            <Field label={t('help.message')}>
              <TextArea
                required
                minLength={10}
                maxLength={2000}
                rows={5}
                value={f.message}
                placeholder={t('help.messagePh')}
                onChange={(e) => setF({ ...f, message: e.target.value })}
              />
            </Field>
          </div>
          <button className={`${pillBtn} mt-4`} disabled={busy}>
            {t('help.send')}
          </button>
        </Panel>
      </form>
    </main>
  );
}
export default function Page() {
  return (
    <AuthGate>
      <Help />
    </AuthGate>
  );
}
