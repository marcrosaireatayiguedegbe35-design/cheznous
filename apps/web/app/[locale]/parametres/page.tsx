'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatDate } from '@plateforme/shared';
import { AuthGate } from '../../../components/auth-gate';
import { ErrorBox, Field, TextInput } from '../../../components/form';
import { PageHeader } from '../../../components/page-header';
import { Kv, Panel, ghostBtn, pillBtn } from '../../../components/panel';
import { api, errMsg } from '../../../lib/api';
import { t } from '../../../lib/i18n';
import { useSession } from '../../../lib/session';

/** Paramètres (modèle LoveLink) : préférences, puis compte. La sécurité a sa propre page. */
function Settings() {
  const { me, refresh } = useSession();
  const [prefs, setPrefs] = useState({ email: true, sms: true });
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ name: me?.name ?? '', email: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/me/preferences')
      .then((p) => setPrefs({ email: p.email !== false, sms: p.sms !== false }))
      .catch(() => {});
  }, []);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await fn();
      setMsg(ok);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
      <PageHeader title={t('settings.title')} backHref="/fr/profil" />
      {msg && (
        <p
          role="status"
          className="mb-4 rounded-2xl bg-brand-soft px-4 py-3 font-semibold text-brand"
        >
          {msg}
        </p>
      )}
      <ErrorBox message={err} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            () => api('/me/preferences', { method: 'PATCH', body: prefs }),
            t('settings.saved'),
          );
        }}
      >
        <Panel title={t('settings.prefs')}>
          <p className="mb-2 text-sm text-muted">{t('settings.prefsHint')}</p>
          <label className="flex min-h-touch items-center gap-3 border-b border-brand/10 py-2">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[rgb(12,74,58)]"
              checked={prefs.email}
              onChange={(e) => setPrefs({ ...prefs, email: e.target.checked })}
            />
            {t('settings.email')}
          </label>
          <label className="flex min-h-touch items-center gap-3 py-2">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[rgb(12,74,58)]"
              checked={prefs.sms}
              onChange={(e) => setPrefs({ ...prefs, sms: e.target.checked })}
            />
            {t('settings.sms')}
          </label>
          <button className={`${pillBtn} mt-3`} disabled={busy}>
            {t('settings.save')}
          </button>
        </Panel>
      </form>

      <Panel title={t('settings.account')}>
        <Kv label={t('settings.name')}>{me?.name}</Kv>
        <Kv label={t('settings.phone')}>{me?.phone}</Kv>
        <Kv label={t('settings.profile')}>
          {me?.profile
            ? `${me.profile.displayName} · ${t(`kind.${me.profile.kind}`)}`
            : t('settings.noProfile')}
        </Kv>
        <Kv label={t('settings.identity')}>
          {me?.identityVerifiedAt
            ? t('badge.identityVerified', { date: formatDate(new Date(me.identityVerifiedAt)) })
            : me?.identityPending
              ? t('dash.identityPending')
              : t('dash.identityNone')}
        </Kv>
        {!edit ? (
          <button
            className={`${ghostBtn} mt-4`}
            onClick={() => {
              setForm({ name: me?.name ?? '', email: '' });
              setEdit(true);
            }}
          >
            {t('settings.editProfile')}
          </button>
        ) : (
          <form
            className="mt-4 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await api('/me', {
                  method: 'PATCH',
                  body: { name: form.name, email: form.email || undefined },
                });
                await refresh();
                setEdit(false);
              }, t('settings.profileSaved'));
            }}
          >
            <Field label={t('settings.name')}>
              <TextInput
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={t('settings.emailLabel')}>
              <TextInput
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <div className="flex gap-3">
              <button type="button" className={ghostBtn} onClick={() => setEdit(false)}>
                {t('settings.cancel')}
              </button>
              <button className={pillBtn} disabled={busy}>
                {t('settings.save')}
              </button>
            </div>
          </form>
        )}
        {me?.profile && (
          <Link
            href={`/fr/annonceur/${me.profile.slug}`}
            className="mt-3 block text-center font-semibold text-brand underline"
          >
            {t('profile.see')}
          </Link>
        )}
      </Panel>

      {!me?.identityVerifiedAt && (
        <Panel title={t('settings.verifyTitle')}>
          <p className="text-sm text-muted">{t('settings.verifyBody')}</p>
          {me?.identityPending ? (
            <p className="mt-3 rounded-2xl bg-brand-soft px-4 py-3 font-semibold text-brand">
              {t('dash.identityPending')}
            </p>
          ) : (
            <button
              className={`${ghostBtn} mt-3`}
              onClick={() =>
                run(async () => {
                  await api('/me/verifications/identity-request', { body: {} });
                  await refresh();
                }, t('dash.identityRequested'))
              }
            >
              {t('dash.requestIdentity')}
            </button>
          )}
        </Panel>
      )}
    </main>
  );
}
export default function Page() {
  return (
    <AuthGate>
      <Settings />
    </AuthGate>
  );
}
