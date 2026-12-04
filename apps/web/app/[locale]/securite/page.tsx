'use client';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@plateforme/ui';
import { AuthGate } from '../../../components/auth-gate';
import { ErrorBox, Field, TextInput } from '../../../components/form';
import { PageHeader } from '../../../components/page-header';
import { Panel, dangerBtn, ghostBtn, pillBtn } from '../../../components/panel';
import { api, errMsg } from '../../../lib/api';
import { t } from '../../../lib/i18n';

/** Confidentialité & sécurité (modèle LoveLink) : ce que les autres voient, mot de passe, appareils, données, conseils, suppression. */
function Security() {
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [sessions, setSessions] = useState<any[]>([]);
  const [del, setDel] = useState({ open: false, password: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setSessions(await api('/auth/sessions')), []);
  useEffect(() => {
    void load();
  }, [load]);
  // Lien direct depuis le menu Profil : /fr/securite#supprimer ouvre la confirmation
  useEffect(() => {
    if (window.location.hash !== '#supprimer') return;
    setDel({ open: true, password: '' });
    setTimeout(
      () =>
        document
          .getElementById('supprimer')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      200,
    );
  }, []);
  const savePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (pw.next.length < 8) return setErr(t('security.pwShort'));
    if (pw.next !== pw.confirm) return setErr(t('security.pwMismatch'));
    setBusy(true);
    try {
      await api('/me/password', { body: { current: pw.current, password: pw.next } });
      setPw({ current: '', next: '', confirm: '' });
      setMsg(t('security.pwChanged'));
      await load();
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api('/me', { method: 'DELETE', body: { password: del.password } });
      location.href = '/fr';
    } catch (x) {
      setErr(errMsg(x));
      setBusy(false);
    }
  };
  return (
    <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
      <PageHeader title={t('security.title')} backHref="/fr/profil" />
      {msg && (
        <p
          role="status"
          className="mb-4 rounded-2xl bg-brand-soft px-4 py-3 font-semibold text-brand"
        >
          {msg}
        </p>
      )}
      <ErrorBox message={err} />

      <Panel title={t('security.seen')}>
        <p className="text-sm text-muted">{t('security.seenBody')}</p>
      </Panel>

      <form onSubmit={savePw}>
        <Panel title={t('security.password')}>
          <div className="flex flex-col gap-3">
            <Field label={t('security.current')}>
              <TextInput
                type="password"
                autoComplete="current-password"
                value={pw.current}
                onChange={(e) => setPw({ ...pw, current: e.target.value })}
              />
            </Field>
            <Field label={t('security.new')} hint={t('security.newHint')}>
              <TextInput
                type="password"
                autoComplete="new-password"
                value={pw.next}
                onChange={(e) => setPw({ ...pw, next: e.target.value })}
              />
            </Field>
            <Field label={t('security.confirm')}>
              <TextInput
                type="password"
                autoComplete="new-password"
                value={pw.confirm}
                onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              />
            </Field>
          </div>
          <button className={`${pillBtn} mt-4`} disabled={busy || !pw.current || !pw.next}>
            {t('security.change')}
          </button>
        </Panel>
      </form>

      <Panel title={t('security.sessions')}>
        <ul className="flex flex-col gap-2">
          {sessions.map((s) => (
            <li
              key={s.id}
              className="flex items-center gap-3 border-b border-brand/10 py-2 last:border-b-0"
            >
              <span className="min-w-0 flex-1 truncate text-sm">
                {(s.ua ?? '').slice(0, 48) || '—'}
                {s.current && (
                  <b className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand">
                    {t('dash.current')}
                  </b>
                )}
              </span>
              {!s.current && (
                <button
                  className="min-h-touch rounded-full bg-brand-soft px-4 text-sm font-bold text-brand"
                  onClick={async () => {
                    await api(`/auth/sessions/${s.id}`, { method: 'DELETE' });
                    await load();
                  }}
                >
                  {t('dash.revoke')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title={t('security.data')}>
        <p className="mb-3 text-sm text-muted">{t('security.dataBody')}</p>
        <a className={ghostBtn} href="/api/v1/me/export" download="mes-donnees.json">
          <Icon name="download" size={20} /> {t('dash.export')}
        </a>
      </Panel>

      <Panel title={t('security.tips')}>
        <ul className="grid list-disc gap-2 pl-5 text-sm text-muted">
          {[1, 2, 3, 4].map((n) => (
            <li key={n}>{t(`security.tip${n}`)}</li>
          ))}
        </ul>
      </Panel>

      <Panel title={t('security.delete')} id="supprimer" danger>
        <p className="mb-3 text-sm text-muted">{t('security.deleteBody')}</p>
        {!del.open ? (
          <button className={dangerBtn} onClick={() => setDel({ open: true, password: '' })}>
            <Icon name="trash" size={20} /> {t('security.delete')}
          </button>
        ) : (
          <form onSubmit={remove} className="flex flex-col gap-3">
            <Field label={t('security.deleteConfirm')}>
              <TextInput
                type="password"
                autoComplete="current-password"
                value={del.password}
                onChange={(e) => setDel({ ...del, password: e.target.value })}
              />
            </Field>
            <div className="flex gap-3">
              <button
                type="button"
                className={ghostBtn}
                onClick={() => setDel({ open: false, password: '' })}
              >
                {t('settings.cancel')}
              </button>
              <button className={pillBtn} disabled={busy || !del.password}>
                {t('security.deleteDo')}
              </button>
            </div>
          </form>
        )}
      </Panel>
    </main>
  );
}
export default function Page() {
  return (
    <AuthGate>
      <Security />
    </AuthGate>
  );
}
