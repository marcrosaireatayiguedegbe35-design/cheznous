'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  AuthError,
  AuthField,
  AuthPassword,
  AuthShell,
  AuthSubmit,
} from '../../../components/auth-shell';
import { api, errMsg } from '../../../lib/api';
import { mergeFavs } from '../../../lib/favs';
import { t } from '../../../lib/i18n';
import { useSession } from '../../../lib/session';

const REMEMBER_KEY = 'chez-nous-phone';

export default function LoginPage() {
  const { refresh } = useSession();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpMode, setOtpMode] = useState(false);
  const [remember, setRemember] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) {
        setPhone(saved);
        setRemember(true);
      }
    } catch {
      /* stockage indisponible : sans conséquence */
    }
  }, []);

  const done = async () => {
    try {
      if (remember) localStorage.setItem(REMEMBER_KEY, phone.trim());
      else localStorage.removeItem(REMEMBER_KEY);
    } catch {
      /* ignoré */
    }
    await mergeFavs();
    await refresh();
    const next = new URLSearchParams(location.search).get('next');
    location.href = next && next.startsWith('/') ? next : '/fr/tableau-de-bord';
  };

  return (
    <AuthShell title={t('auth.loginTitle')} sub={t('auth.loginSub')} shake={shake}>
      <form
        style={{ display: 'contents' }}
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          setBusy(true);
          try {
            if (otpMode) await api('/auth/otp/verify', { body: { phone, code, purpose: 'login' } });
            else await api('/auth/login', { body: { phone, password } });
            await done();
          } catch (x: any) {
            setErr(x.code === 'phone_not_verified' ? t('err.phone_not_verified') : errMsg(x));
            setShake((n) => n + 1);
            setBusy(false);
          }
        }}
      >
        <AuthError message={err} />
        <AuthField label={t('auth.phone')} hint={t('auth.phoneHint')}>
          <input
            required
            autoFocus
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </AuthField>
        {otpMode ? (
          <>
            <button
              type="button"
              className="lg4-ghost"
              style={{ marginTop: 0, marginBottom: '1.1rem' }}
              onClick={async () => {
                setErr(null);
                try {
                  const r = await api('/auth/otp/send', { body: { phone, purpose: 'login' } });
                  setSent(r.devCode ?? '');
                } catch (x) {
                  setErr(errMsg(x));
                }
              }}
            >
              {t('auth.sendCode')}
            </button>
            {sent !== null && (
              <p role="status" className="lg4-help" style={{ margin: '0 0 1.1rem' }}>
                {t('auth.codeSent')} {sent && `(dev : ${sent})`}
              </p>
            )}
            <AuthField label={t('auth.code')}>
              <input
                required
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </AuthField>
          </>
        ) : (
          <div className="lg4-field">
            <label htmlFor="pw">
              <span>{t('auth.password')}</span>
            </label>
            <AuthPassword
              id="pw"
              required
              autoComplete="current-password"
              placeholder={t('auth.password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}
        <div className="lg4-meta">
          <label className="lg4-remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            <span>{t('auth.remember')}</span>
          </label>
          <Link href="/fr/mot-de-passe" className="lg4-forgot">
            {t('auth.forgot')}
          </Link>
        </div>
        <AuthSubmit busy={busy}>{t('auth.login')}</AuthSubmit>
      </form>
      <button
        type="button"
        className="lg4-forgot"
        style={{ marginTop: '1rem', textAlign: 'left' }}
        onClick={() => setOtpMode(!otpMode)}
      >
        {otpMode ? t('auth.usePassword') : t('auth.useOtp')}
      </button>
      <p className="lg4-or">
        <Link href="/fr/inscription">{t('auth.noAccount')}</Link>
      </p>
    </AuthShell>
  );
}
