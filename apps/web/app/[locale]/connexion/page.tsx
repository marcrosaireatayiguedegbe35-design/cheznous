'use client';
import Link from 'next/link';
import { useState } from 'react';
import { AuthError, AuthShell, AuthSubmit, AuthInput } from '../../../components/auth-shell';
import { api, errMsg } from '../../../lib/api';
import { mergeFavs } from '../../../lib/favs';
import { t } from '../../../lib/i18n';
import { useSession } from '../../../lib/session';

export default function LoginPage() {
  const { refresh } = useSession();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpMode, setOtpMode] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  const done = async () => {
    await mergeFavs();
    await refresh();
    const next = new URLSearchParams(location.search).get('next');
    location.href = next && next.startsWith('/') ? next : '/fr/tableau-de-bord';
  };

  return (
    <AuthShell title={t('auth.loginTitle')} sub={t('auth.loginSub')} shake={shake}>
      <form
        style={{ display: 'contents' }}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          if (!phone.trim() || (otpMode ? !code : !password)) {
            setErr(t('err.generic_fields'));
            setShake((n) => n + 1);
            return;
          }
          setBusy(true);
          try {
            if (otpMode) await api('/auth/otp/verify', { body: { phone, code, purpose: 'login' } });
            else await api('/auth/login', { body: { phone, password } });
            await done();
          } catch (x: any) {
            if (x.code === 'phone_not_verified') {
              // Compte créé mais pas confirmé : on renvoie un code par e-mail et on reprend la confirmation.
              try {
                await api('/auth/otp/send', { body: { phone, purpose: 'signup' } });
              } catch {
                /* le renvoi est aussi proposé sur la page suivante */
              }
              location.href = `/fr/inscription?confirm=${encodeURIComponent(phone.trim())}`;
              return;
            }
            setErr(errMsg(x));
            setShake((n) => n + 1);
            setBusy(false);
          }
        }}
      >
        <AuthError message={err} />
        <AuthInput
          icon="phone"
          label={t('auth.phone')}
          hint={t('auth.phoneHint')}
          inputMode="tel"
          autoComplete="tel"
          autoFocus
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        {otpMode ? (
          <>
            <button
              type="button"
              className="al-btn ghost"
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
              <p role="status" className="al-banner ok">
                {t('auth.codeSent')} {sent && `(dev : ${sent})`}
              </p>
            )}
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
          </>
        ) : (
          <AuthInput
            icon="lock"
            type="password"
            label={t('auth.password')}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {!otpMode && (
          <p className="al-forgot">
            <Link
              href="/fr/mot-de-passe"
              style={{ color: '#fff', fontWeight: 600, textDecoration: 'underline' }}
            >
              {t('auth.forgot')}
            </Link>
          </p>
        )}
        <AuthSubmit busy={busy}>{t('auth.login')}</AuthSubmit>
      </form>
      <p className="al-foot">
        <button type="button" className="al-link" onClick={() => setOtpMode(!otpMode)}>
          {otpMode ? t('auth.usePassword') : t('auth.useOtp')}
        </button>
      </p>
      <p className="al-foot">
        {t('auth.noAccountShort')} <Link href="/fr/inscription">{t('auth.signupShort')}</Link>
      </p>
    </AuthShell>
  );
}
