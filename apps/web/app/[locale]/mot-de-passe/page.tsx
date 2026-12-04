'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AuthError, AuthInput, AuthShell, AuthSubmit } from '../../../components/auth-shell';
import { api, errMsg } from '../../../lib/api';
import { t } from '../../../lib/i18n';

/** Mot de passe oublié : un code à 6 chiffres part à l'adresse e-mail du compte. */
export default function ResetPage() {
  const [id, setId] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'ask' | 'code' | 'done'>('ask');
  const [dev, setDev] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [wait, setWait] = useState(0);
  const who = () => (id.includes('@') ? { email: id.trim() } : { phone: id.trim() });
  const fail = (m: string) => {
    setErr(m);
    setShake((n) => n + 1);
    setBusy(false);
  };
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = async () => {
    const r = await api('/auth/password/reset-request', { body: who() });
    setDev(r.devCode ?? '');
    setWait(60);
  };

  return (
    <AuthShell
      title={step === 'done' ? t('auth.resetDoneTitle') : t('auth.resetTitle')}
      sub={step === 'ask' ? t('auth.forgotSub') : undefined}
      shake={shake}
      closeHref="/fr/connexion"
    >
      {step === 'ask' && (
        <form
          style={{ display: 'contents' }}
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            if (!id.trim()) return fail(t('err.generic_fields'));
            setBusy(true);
            try {
              await send();
              setStep('code');
              setBusy(false);
            } catch (x) {
              fail(errMsg(x));
            }
          }}
        >
          <AuthError message={err} />
          <AuthInput
            icon="mail"
            label={t('auth.identifier')}
            autoComplete="username"
            autoFocus
            value={id}
            onChange={(e) => setId(e.target.value)}
          />
          <AuthSubmit busy={busy}>{t('auth.sendCode')}</AuthSubmit>
        </form>
      )}
      {step === 'code' && (
        <form
          style={{ display: 'contents' }}
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            if (code.length !== 6) return fail(t('auth.code'));
            if (password.length < 8) return fail(t('auth.passwordHint'));
            if (password !== confirm) return fail(t('auth.passwordMismatch'));
            setBusy(true);
            try {
              await api('/auth/password/reset', { body: { ...who(), code, password } });
              setStep('done');
              setBusy(false);
            } catch (x) {
              fail(errMsg(x));
            }
          }}
        >
          <p className="al-banner ok" role="status">
            {t('auth.codeSent')} {dev && <span>(dev : {dev})</span>}
          </p>
          <AuthError message={err} />
          <input
            className="al-otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="••••••"
            aria-label={t('auth.code')}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <AuthInput
            icon="lock"
            type="password"
            label={t('auth.newPassword')}
            placeholder={t('auth.passwordHint')}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <AuthInput
            icon="lock"
            type="password"
            label={t('auth.confirm')}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <AuthSubmit busy={busy}>{t('auth.reset')}</AuthSubmit>
          <p className="al-foot">
            <button
              type="button"
              className="al-link"
              disabled={wait > 0}
              onClick={() => send().catch((x) => setErr(errMsg(x)))}
            >
              {wait > 0 ? t('auth.resendIn', { s: wait }) : t('auth.resend')}
            </button>
          </p>
        </form>
      )}
      {step === 'done' && (
        <>
          <p className="al-banner ok" role="status">
            {t('auth.resetDone')}
          </p>
          <Link href="/fr/connexion" className="al-btn">
            {t('auth.login')}
          </Link>
        </>
      )}
      <p className="al-foot">
        <Link href="/fr/connexion">{t('auth.backToLogin')}</Link>
      </p>
    </AuthShell>
  );
}
